import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase-admin";
import { funcaoAusente } from "@/lib/rpc";
import { enviarAlerta } from "@/lib/alertas";
import { hojeBrasilia, viradaDiariaEscala } from "@/lib/escala";
import {
  MetaApiErro,
  compararTextoSeguro,
  configDaPagina,
  idMetaValido,
  listarFormulariosDaPagina,
  listarLeadsDoFormulario,
  obterConfigMeta,
  type ConfigMeta,
} from "@/lib/meta";
import {
  gravarEventos,
  notificarAtribuicoes,
  processarLista,
  processarPendentes,
  type NovoEventoMeta,
  type ResumoProcessamento,
} from "@/lib/meta-processar";

// Rotina periódica da integração Meta. Protegida por
// Authorization: Bearer ${CRON_SECRET} (a Vercel envia esse header nos crons).
//   1. Reprocessa eventos recebido/erro vencidos (até 50).
//   2. Distribui filas paradas (leads sem corretor em equipes ativas).
//   3. Reconcilia as últimas 3 h de todos os formulários ativos de cada Página
//      conectada, descobertos na Meta a cada rodada (leads que a Meta não avisou
//      ou cujo aviso se perdeu). Não é preciso cadastrar formulário.
// Resposta: resumo sem dados pessoais.

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const PRAZO_TOTAL_MS = 50000;
const PRAZO_PENDENTES_MS = 20000;
const PRAZO_FILAS_MS = 30000; // acumulado desde o início
const JANELA_RECONCILIACAO_S = 3 * 60 * 60;
const MAX_FORMULARIOS = 60;
// Por Página: os formulários mais novos são lidos em toda rodada; os demais
// ativos entram numa fatia que gira a cada rodada.
const FORMULARIOS_FIXOS_POR_PAGINA = 20;
const FATIA_GIRATORIA = 20;

interface AlvoReconciliacao {
  formId: string;
  pageId: string;
  config: ConfigMeta;
}

async function alertarSemAcesso(pageId: string, err: MetaApiErro): Promise<void> {
  await enviarAlerta(
    "Sem acesso aos leads de uma Página da Meta",
    `A leitura dos leads da Página ${pageId} falhou com ${err.codigoCurto()}. Confira se a Página ainda ` +
      `dá acesso de Anúncios ao perfil da equipe Lead Master e se o META_ACCESS_TOKEN cobre essa Página.`
  );
}

interface RpcFila {
  status?: string;
  distribuidos?: number;
  restantes?: number;
  atribuicoes?: { lead_id?: string; corretor_id?: string }[];
}

export async function GET(req: NextRequest) {
  const inicio = Date.now();

  const segredo = (process.env.CRON_SECRET ?? "").trim();
  if (!segredo) {
    return NextResponse.json({ erro: "cron_nao_configurado" }, { status: 503 });
  }
  if (!compararTextoSeguro(req.headers.get("authorization") ?? "", `Bearer ${segredo}`)) {
    return NextResponse.json({ erro: "nao_autorizado" }, { status: 401 });
  }

  let admin: ReturnType<typeof createSupabaseAdmin>;
  try {
    admin = createSupabaseAdmin();
  } catch {
    return NextResponse.json({ erro: "servico_indisponivel" }, { status: 503 });
  }

  const avisos: string[] = [];
  let migrationPendente = false;

  // ── 0. Escala de plantão de hoje (troca diária, uma vez por dia) ─────
  {
    const { data: comEscala } = await admin
      .from("escala_plantao")
      .select("imobiliaria_id")
      .eq("data", hojeBrasilia())
      .limit(1000);
    const imobs = new Set(
      ((comEscala ?? []) as { imobiliaria_id: string }[]).map((r) => String(r.imobiliaria_id))
    );
    for (const imobId of Array.from(imobs)) await viradaDiariaEscala(imobId, admin);
  }

  // ── 1. Eventos pendentes ─────────────────────────────────────────────
  const pendentes: ResumoProcessamento = await processarPendentes(50, PRAZO_PENDENTES_MS, { admin });
  if (pendentes.migration_pendente) {
    migrationPendente = true;
    avisos.push("meta_eventos_ausente");
  }
  if (pendentes.falha_banco) avisos.push("falha_banco_eventos");

  // ── 2. Filas paradas ────────────────────────────────────────────────
  const filas = { equipes: 0, distribuidos: 0, restantes: 0, erros: 0 };
  {
    const { data: parados, error } = await admin
      .from("leads")
      .select("imobiliaria_id, equipe_id")
      .is("corretor_id", null)
      .not("status", "in", "(fechado,venda_concluida,perdido)")
      .limit(2000);

    if (error) {
      console.error("[cron meta] leitura de leads parados:", error.code, error.message);
      avisos.push("falha_leitura_filas");
    } else {
      const pares = new Map<string, string>(); // equipe_id → imobiliaria_id
      for (const row of (parados ?? []) as { imobiliaria_id: string; equipe_id: string | null }[]) {
        if (row.equipe_id) pares.set(String(row.equipe_id), String(row.imobiliaria_id));
      }

      const equipeIds = Array.from(pares.keys());
      const ativas = new Set<string>();
      if (equipeIds.length > 0) {
        const { data: equipes, error: erroEq } = await admin
          .from("equipes")
          .select("id, imobiliaria_id")
          .in("id", equipeIds)
          .eq("ativo", true);
        if (erroEq) {
          console.error("[cron meta] leitura de equipes:", erroEq.code, erroEq.message);
          avisos.push("falha_leitura_equipes");
        }
        for (const eq of (equipes ?? []) as { id: string; imobiliaria_id: string }[]) {
          if (pares.get(String(eq.id)) === String(eq.imobiliaria_id)) ativas.add(String(eq.id));
        }
      }

      for (const equipeId of Array.from(ativas)) {
        if (Date.now() - inicio > PRAZO_FILAS_MS) {
          avisos.push("filas_interrompidas_por_prazo");
          break;
        }
        const imobId = pares.get(equipeId)!;
        const { data, error: rpcErro } = await admin.rpc("distribuir_fila_equipe", {
          p: { imobiliaria_id: imobId, equipe_id: equipeId },
        });
        if (rpcErro) {
          if (funcaoAusente(rpcErro)) {
            migrationPendente = true;
            avisos.push("distribuir_fila_equipe_ausente");
            break;
          }
          console.error("[cron meta] distribuir_fila_equipe:", equipeId, rpcErro.code, rpcErro.message);
          filas.erros += 1;
          continue;
        }
        const r = (data ?? {}) as RpcFila;
        if (r.status !== "ok") continue;
        filas.equipes += 1;
        filas.distribuidos += Number(r.distribuidos ?? 0);
        filas.restantes += Number(r.restantes ?? 0);

        const corretores = (r.atribuicoes ?? [])
          .map((a) => (a.corretor_id ? String(a.corretor_id) : ""))
          .filter((id) => id.length > 0);
        if (corretores.length > 0) {
          await notificarAtribuicoes(admin, imobId, corretores);
        }
      }
    }
  }

  // ── 3. Reconciliação ────────────────────────────────────────────────
  // Lê as últimas 3 h de TODOS os formulários ativos de cada Página conectada,
  // descobertos na Meta a cada rodada (inclusive os criados depois), e também
  // dos formulários vinculados a uma equipe. Ninguém precisa cadastrar formulário.
  const reconciliacao = {
    paginas: 0,
    formularios_encontrados: 0,
    formularios: 0,
    leads_lidos: 0,
    eventos_criados: 0,
    erros_graph: 0,
    truncados: 0,
    processamento: null as ResumoProcessamento | null,
  };

  const config = obterConfigMeta();
  if (pendentes.migration_pendente) {
    avisos.push("reconciliacao_ignorada_migration_pendente");
  } else if (!config.accessToken || !config.appSecret) {
    avisos.push("reconciliacao_ignorada_meta_nao_configurada");
  } else {
    const [integRes, regrasRes] = await Promise.all([
      admin.from("integracoes_meta").select("page_id").eq("ativo", true),
      admin
        .from("meta_roteamento")
        .select("page_id, form_id")
        .eq("ativo", true)
        .not("form_id", "is", null),
    ]);

    if (integRes.error || regrasRes.error) {
      if (funcaoAusente(integRes.error) || funcaoAusente(regrasRes.error)) {
        migrationPendente = true;
        avisos.push("integracao_meta_ausente");
      } else {
        const e = integRes.error ?? regrasRes.error;
        console.error("[cron meta] leitura de Páginas e vínculos:", e?.code, e?.message);
        avisos.push("falha_leitura_integracoes");
      }
    } else {
      const paginas = Array.from(
        new Set(
          ((integRes.data ?? []) as { page_id: string }[])
            .map((i) => String(i.page_id))
            .filter((p) => idMetaValido(p))
        )
      );
      const vinculados = new Map<string, string[]>(); // page_id → formulários vinculados
      for (const r of (regrasRes.data ?? []) as { page_id: string; form_id: string | null }[]) {
        if (!idMetaValido(r.form_id)) continue;
        const p = String(r.page_id);
        const lista = vinculados.get(p) ?? [];
        if (!lista.includes(r.form_id)) lista.push(r.form_id);
        vinculados.set(p, lista);
      }

      // Cada rodada lê os formulários mais novos de cada Página e mais uma
      // fatia que gira entre os outros ainda ativos.
      const rodada = Math.floor(Date.now() / (5 * 60 * 1000));
      const fixos: AlvoReconciliacao[] = [];
      const girando: AlvoReconciliacao[] = [];

      for (const pageId of paginas) {
        const restante = inicio + PRAZO_TOTAL_MS - Date.now();
        if (restante < 12000) {
          avisos.push("reconciliacao_interrompida_por_prazo");
          break;
        }

        let configPagina: ConfigMeta;
        try {
          configPagina = await configDaPagina(pageId, config, { timeoutMs: 5000 });
        } catch (err) {
          reconciliacao.erros_graph += 1;
          avisos.push("pagina_sem_acesso");
          if (err instanceof MetaApiErro) {
            console.warn("[cron meta] token da Página", pageId, err.codigoCurto());
            if (err.tipo !== "transitorio") await alertarSemAcesso(pageId, err);
          }
          continue;
        }
        reconciliacao.paginas += 1;

        let ativos: string[] = [];
        try {
          const r = await listarFormulariosDaPagina(pageId, configPagina, {
            maxPaginas: 5,
            prazoFinal: Date.now() + Math.min(10000, restante - 8000),
          });
          ativos = r.formularios
            .filter((f) => (f.status ?? "").toUpperCase() === "ACTIVE")
            .map((f) => f.id);
          reconciliacao.formularios_encontrados += ativos.length;
          if (r.truncado) avisos.push("lista_de_formularios_truncada");
        } catch (err) {
          // Sem a lista, segue só com os formulários vinculados.
          reconciliacao.erros_graph += 1;
          avisos.push("formularios_nao_listados");
          if (err instanceof MetaApiErro) {
            console.warn("[cron meta] formulários da Página", pageId, err.codigoCurto());
            if (err.tipo === "token" || err.tipo === "permissao") await alertarSemAcesso(pageId, err);
          }
        }

        const daPagina = Array.from(new Set([...(vinculados.get(pageId) ?? []), ...ativos]));
        for (const formId of daPagina.slice(0, FORMULARIOS_FIXOS_POR_PAGINA)) {
          fixos.push({ formId, pageId, config: configPagina });
        }
        const resto = daPagina.slice(FORMULARIOS_FIXOS_POR_PAGINA);
        if (resto.length > 0) {
          const corte = (rodada * FATIA_GIRATORIA) % resto.length;
          for (const formId of [...resto.slice(corte), ...resto.slice(0, corte)]) {
            girando.push({ formId, pageId, config: configPagina });
          }
        }
      }

      const alvos = [...fixos, ...girando];
      if (alvos.length > MAX_FORMULARIOS) avisos.push("reconciliacao_limitada_formularios");

      const desde = Math.floor(Date.now() / 1000) - JANELA_RECONCILIACAO_S;
      const novosEventos: NovoEventoMeta[] = [];
      const paginasSemToken = new Set<string>();

      for (const { formId, pageId, config: configPagina } of alvos.slice(0, MAX_FORMULARIOS)) {
        if (paginasSemToken.has(pageId)) continue;
        const restante = inicio + PRAZO_TOTAL_MS - Date.now();
        if (restante < 8000) {
          avisos.push("reconciliacao_interrompida_por_prazo");
          break;
        }
        try {
          const res = await listarLeadsDoFormulario(formId, desde, configPagina, {
            maxPaginas: 5,
            limitePorPagina: 100,
            prazoFinal: Date.now() + Math.min(10000, restante - 6000),
          });
          reconciliacao.formularios += 1;
          reconciliacao.leads_lidos += res.leads.length;
          if (res.truncado) reconciliacao.truncados += 1;
          for (const l of res.leads) {
            novosEventos.push({
              leadgen_id: l.id,
              page_id: pageId,
              form_id: l.form_id ?? formId,
              ad_id: l.ad_id,
              adgroup_id: null,
              origem: "reconciliacao",
              payload: {
                fonte: "reconciliacao",
                leadgen_id: l.id,
                form_id: l.form_id ?? formId,
                ad_id: l.ad_id,
                created_time: l.created_time,
              },
            });
          }
        } catch (err) {
          reconciliacao.erros_graph += 1;
          if (err instanceof MetaApiErro) {
            console.warn("[cron meta] reconciliação do formulário", formId, err.codigoCurto());
            if (err.tipo === "token") {
              paginasSemToken.add(pageId);
              await enviarAlerta(
                "Token de acesso da Meta inválido ou expirado",
                `A reconciliação de leads da Página ${pageId} falhou com ${err.codigoCurto()}. Gere um novo ` +
                  `META_ACCESS_TOKEN, atualize a variável na Vercel e faça um novo deploy.`
              );
              avisos.push("token_meta_invalido");
            }
          } else {
            console.error("[cron meta] reconciliação: erro inesperado no formulário", formId);
          }
        }
      }

      if (novosEventos.length > 0) {
        const gravacao = await gravarEventos(admin, novosEventos);
        if (!gravacao.ok) {
          avisos.push("falha_gravacao_reconciliacao");
          if (gravacao.migration_pendente) migrationPendente = true;
        } else {
          reconciliacao.eventos_criados = gravacao.novos.length;
          if (gravacao.novos.length > 0) {
            reconciliacao.processamento = await processarLista(
              admin,
              gravacao.novos.map((n) => n.id),
              inicio + PRAZO_TOTAL_MS
            );
          }
        }
      }
    }
  }

  const resumo = {
    status: migrationPendente ? "migration_pendente" : "ok",
    duracao_ms: Date.now() - inicio,
    pendentes,
    filas,
    reconciliacao,
    avisos,
  };

  console.info(
    `[cron meta] pendentes=${pendentes.selecionados} processados=${pendentes.processados} ` +
      `filas=${filas.distribuidos} reconciliados=${reconciliacao.eventos_criados} ` +
      `avisos=${avisos.join("|") || "-"} ms=${resumo.duracao_ms}`
  );

  return NextResponse.json(resumo, { status: migrationPendente ? 503 : 200 });
}
