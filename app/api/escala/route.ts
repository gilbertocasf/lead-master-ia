import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createSupabaseServer } from "@/lib/supabase-server";
import { createSupabaseAdmin } from "@/lib/supabase-admin";
import { isMockMode } from "@/lib/supabase";
import { funcaoAusente } from "@/lib/rpc";
import {
  MES_RE,
  aplicarEscala,
  dataValida,
  diaDaSemana,
  diasNoMes,
  hojeBrasilia,
  type ResultadoAplicacao,
} from "@/lib/escala";

// Calendário de plantões — gravação da escala.
// Ações (POST, JSON):
//   definir_dia  { equipe_id, data, corretor_ids[] }        quem fica de plantão num dia
//   trocar       { equipe_id, data, sai_id, entra_id, data_volta? }
//                quem estava de plantão passa o dia para outro (e, se informado,
//                recebe de volta o plantão do outro em data_volta)
//   montar_mes   { equipe_id, meses[], semana[7][] }        escala pelo dia da semana
//                (semana[0] = domingo … semana[6] = sábado); só dias de hoje em diante.
//                meses: lista de "AAAA-MM" escolhidos (1 a 12, até 2 anos à frente);
//                ainda aceita { mes } sozinho, como antes
// Quem pode: administrador (qualquer equipe) e gestor (só a própria equipe).
// Dias que já passaram não mudam.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_MESES = 12;
/** Até quantos meses à frente do mês atual a escala pode ser montada. */
const HORIZONTE_MESES = 23;
const LOTE_INSERT = 1000;

/** "2026-12" + 1 → "2027-01" */
function somarMeses(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  const total = a * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

type AdminClient = ReturnType<typeof createSupabaseAdmin>;

const erro = (codigo: string, status: number) => NextResponse.json({ erro: codigo }, { status });

function listaDeIds(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  if (!v.every((x) => typeof x === "string" && UUID_RE.test(x))) return null;
  return Array.from(new Set(v as string[]));
}

/**
 * Troca a escala da equipe nos dias informados pela lista nova de cada dia.
 * Com `intervalos` (como no "Montar"), apaga por faixa de datas em vez de
 * listar cada dia: um ano inteiro não cabe numa URL.
 */
async function substituirDias(
  admin: AdminClient,
  imobiliariaId: string,
  equipeId: string,
  idsDaEquipe: string[],
  dias: { data: string; ids: string[] }[],
  usuarioId: string,
  intervalos?: { de: string; ate: string }[]
) {
  // Cada faixa vira um filtro; sem faixas, a lista de dias.
  const faixas: ({ de: string; ate: string } | null)[] = intervalos ?? [null];
  const datas = dias.map((d) => d.data);

  for (const f of faixas) {
    let q1 = admin
      .from("escala_plantao")
      .delete()
      .eq("imobiliaria_id", imobiliariaId)
      .eq("equipe_id", equipeId);
    q1 = f ? q1.gte("data", f.de).lte("data", f.ate) : q1.in("data", datas);
    const { error: e1 } = await q1;
    if (e1) return e1;

    // Corretor que mudou de equipe pode ter ficado escalado pela equipe antiga.
    if (idsDaEquipe.length > 0) {
      let q2 = admin
        .from("escala_plantao")
        .delete()
        .eq("imobiliaria_id", imobiliariaId)
        .in("corretor_id", idsDaEquipe);
      q2 = f ? q2.gte("data", f.de).lte("data", f.ate) : q2.in("data", datas);
      const { error: e2 } = await q2;
      if (e2) return e2;
    }
  }

  const linhas = dias.flatMap((d) =>
    d.ids.map((corretorId) => ({
      imobiliaria_id: imobiliariaId,
      equipe_id: equipeId,
      corretor_id: corretorId,
      data: d.data,
      criado_por: usuarioId,
    }))
  );
  for (let i = 0; i < linhas.length; i += LOTE_INSERT) {
    const { error: e3 } = await admin.from("escala_plantao").insert(linhas.slice(i, i + LOTE_INSERT));
    if (e3) return e3;
  }
  return null;
}

async function escaladosNoDia(admin: AdminClient, equipeId: string, data: string) {
  const { data: linhas, error } = await admin
    .from("escala_plantao")
    .select("corretor_id")
    .eq("equipe_id", equipeId)
    .eq("data", data);
  if (error) return { ids: null, error };
  return { ids: ((linhas ?? []) as { corretor_id: string }[]).map((l) => String(l.corretor_id)), error: null };
}

export async function POST(req: NextRequest) {
  if (isMockMode) return erro("supabase_nao_configurado", 503);

  // 1. Quem está pedindo
  const sb = createSupabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return erro("nao_autenticado", 401);

  const { data: usuario } = await sb
    .from("usuarios")
    .select("id, imobiliaria_id, role, equipe_id")
    .eq("auth_user_id", user.id)
    .eq("ativo", true)
    .single();
  if (!usuario?.imobiliaria_id) return erro("usuario_sem_imobiliaria", 403);
  if (usuario.role !== "admin" && usuario.role !== "gestor") return erro("sem_permissao", 403);
  if (usuario.role === "gestor" && !usuario.equipe_id) return erro("gestor_sem_equipe", 403);
  const imobiliariaId = String(usuario.imobiliaria_id);
  const usuarioId = String(usuario.id);

  // 2. Pedido
  let body: Record<string, unknown>;
  try {
    const json: unknown = await req.json();
    if (typeof json !== "object" || json === null || Array.isArray(json)) throw new Error();
    body = json as Record<string, unknown>;
  } catch {
    return erro("payload_invalido", 400);
  }
  const acao = body.acao;
  const equipeId = typeof body.equipe_id === "string" ? body.equipe_id : "";
  if (!UUID_RE.test(equipeId)) return erro("equipe_invalida", 400);
  if (usuario.role === "gestor" && equipeId !== String(usuario.equipe_id)) {
    return erro("sem_permissao", 403);
  }

  let admin: AdminClient;
  try {
    admin = createSupabaseAdmin();
  } catch {
    return erro("servico_indisponivel", 503);
  }

  // 3. Equipe e corretores ativos dela
  const { data: equipe } = await admin
    .from("equipes")
    .select("id")
    .eq("id", equipeId)
    .eq("imobiliaria_id", imobiliariaId)
    .eq("ativo", true)
    .maybeSingle();
  if (!equipe) return erro("equipe_invalida", 404);

  const { data: corretores, error: erroCorretores } = await admin
    .from("corretores")
    .select("id")
    .eq("imobiliaria_id", imobiliariaId)
    .eq("equipe_id", equipeId)
    .eq("ativo", true);
  if (erroCorretores) return erro("erro_interno", 500);
  const idsDaEquipe = ((corretores ?? []) as { id: string }[]).map((c) => String(c.id));
  const daEquipe = new Set(idsDaEquipe);
  const todosDaEquipe = (ids: string[]) => ids.every((id) => daEquipe.has(id));

  const hoje = hojeBrasilia();
  const podeMudar = (data: string) => dataValida(data) && data >= hoje;

  // 4. Monta a lista nova de cada dia
  let dias: { data: string; ids: string[] }[] = [];
  let intervalos: { de: string; ate: string }[] | undefined;

  if (acao === "definir_dia") {
    const data = typeof body.data === "string" ? body.data : "";
    if (!dataValida(data)) return erro("data_invalida", 400);
    if (data < hoje) return erro("dia_ja_passou", 409);
    const ids = listaDeIds(body.corretor_ids);
    if (!ids) return erro("payload_invalido", 400);
    if (!todosDaEquipe(ids)) return erro("corretor_fora_da_equipe", 400);
    dias = [{ data, ids }];
  } else if (acao === "trocar") {
    const data = typeof body.data === "string" ? body.data : "";
    const sai = typeof body.sai_id === "string" ? body.sai_id : "";
    const entra = typeof body.entra_id === "string" ? body.entra_id : "";
    const volta = typeof body.data_volta === "string" && body.data_volta ? body.data_volta : null;
    if (!dataValida(data)) return erro("data_invalida", 400);
    if (data < hoje) return erro("dia_ja_passou", 409);
    if (!UUID_RE.test(sai) || !UUID_RE.test(entra) || sai === entra) return erro("payload_invalido", 400);
    if (!daEquipe.has(sai) || !daEquipe.has(entra)) return erro("corretor_fora_da_equipe", 400);

    const noDia = await escaladosNoDia(admin, equipeId, data);
    if (noDia.error) return funcaoAusente(noDia.error) ? erro("migration_pendente", 503) : erro("erro_interno", 500);
    if (!noDia.ids!.includes(sai)) return erro("sai_nao_esta_no_plantao", 409);
    if (noDia.ids!.includes(entra)) return erro("entra_ja_esta_no_plantao", 409);
    dias.push({ data, ids: [...noDia.ids!.filter((id) => id !== sai), entra] });

    if (volta) {
      if (!podeMudar(volta)) return erro("data_volta_invalida", 400);
      if (volta === data) return erro("data_volta_invalida", 400);
      const noVolta = await escaladosNoDia(admin, equipeId, volta);
      if (noVolta.error) return erro("erro_interno", 500);
      if (!noVolta.ids!.includes(entra)) return erro("volta_entra_nao_esta_no_plantao", 409);
      if (noVolta.ids!.includes(sai)) return erro("volta_sai_ja_esta_no_plantao", 409);
      dias.push({ data: volta, ids: [...noVolta.ids!.filter((id) => id !== entra), sai] });
    }
  } else if (acao === "montar_mes") {
    const pedidos: unknown[] | null = Array.isArray(body.meses)
      ? body.meses
      : typeof body.mes === "string"
        ? [body.mes]
        : null;
    if (!pedidos || pedidos.length === 0 || pedidos.length > MAX_MESES) return erro("mes_invalido", 400);
    if (!pedidos.every((m) => typeof m === "string" && MES_RE.test(m))) return erro("mes_invalido", 400);
    const meses = Array.from(new Set(pedidos as string[])).sort();
    if (meses[meses.length - 1] > somarMeses(hoje.slice(0, 7), HORIZONTE_MESES)) {
      return erro("mes_invalido", 400);
    }
    const semana = Array.isArray(body.semana) ? body.semana : null;
    if (!semana || semana.length !== 7) return erro("payload_invalido", 400);
    const porDia: string[][] = [];
    for (const lista of semana) {
      const ids = listaDeIds(lista);
      if (!ids) return erro("payload_invalido", 400);
      if (!todosDaEquipe(ids)) return erro("corretor_fora_da_equipe", 400);
      porDia.push(ids);
    }
    intervalos = [];
    for (const m of meses) {
      const doMes: string[] = [];
      for (let d = 1; d <= diasNoMes(m); d++) {
        const data = `${m}-${String(d).padStart(2, "0")}`;
        if (data < hoje) continue;
        doMes.push(data);
        dias.push({ data, ids: porDia[diaDaSemana(data)] });
      }
      if (doMes.length === 0) continue;
      const faixa = { de: doMes[0], ate: doMes[doMes.length - 1] };
      // Meses seguidos viram uma faixa só (menos idas ao banco).
      const anterior = intervalos[intervalos.length - 1];
      if (anterior && somarMeses(anterior.ate.slice(0, 7), 1) === m && faixa.de === `${m}-01`) {
        anterior.ate = faixa.ate;
      } else {
        intervalos.push(faixa);
      }
    }
    if (dias.length === 0) return erro("mes_ja_passou", 409);
  } else {
    return erro("acao_invalida", 400);
  }

  // 5. Grava
  const erroGravar = await substituirDias(admin, imobiliariaId, equipeId, idsDaEquipe, dias, usuarioId, intervalos);
  if (erroGravar) {
    if (funcaoAusente(erroGravar)) return erro("migration_pendente", 503);
    console.error("[POST /api/escala] gravar:", erroGravar.code, erroGravar.message);
    return erro("erro_interno", 500);
  }

  // 6. Se mexeu em hoje, o plantão de agora já muda
  let agora: ResultadoAplicacao | null = null;
  if (dias.some((d) => d.data === hoje)) {
    try {
      agora = await aplicarEscala(admin, imobiliariaId, hoje, { equipeIds: [equipeId], usuarioId });
    } catch (err) {
      console.error("[POST /api/escala] aplicar hoje:", err instanceof Error ? err.message : "erro");
    }
    revalidatePath("/");
    revalidatePath("/corretores");
    revalidatePath("/equipes");
    revalidatePath("/leads");
    revalidatePath("/pipeline");
  }
  revalidatePath("/calendario");

  return NextResponse.json({ status: "ok", dias: dias.length, agora }, { status: 200 });
}
