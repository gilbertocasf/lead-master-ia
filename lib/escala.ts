// Calendário (escala) de plantões — regras usadas pela tela, pela API e pela
// distribuição de leads. Só roda no servidor (usa a chave de serviço).
//
// Como a escala vira plantão de verdade:
//   - Dia com escala para a equipe: ficam de plantão exatamente os corretores
//     escalados; os outros corretores da equipe saem do plantão.
//   - Dia sem escala para a equipe: nada muda (o plantão fica como estiver,
//     e o gestor continua podendo ligar e desligar na tela de Corretores).
//   - A troca acontece uma vez por dia, no primeiro acesso ou no primeiro lead
//     do dia (o que vier antes), e na hora quando o gestor salva a escala de hoje.

import { createSupabaseAdmin } from "./supabase-admin";
import { hasSupabaseEnv } from "./supabase";
import { funcaoAusente } from "./rpc";
import { corretoresDasAtribuicoes, notificarAtribuicoes } from "./notificacoes";

type AdminClient = ReturnType<typeof createSupabaseAdmin>;

const FUSO = "America/Sao_Paulo";

/** Data de hoje no horário de Brasília, no formato AAAA-MM-DD. */
export function hojeBrasilia(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(agora);
}

export const DATA_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Quantos dias tem o mês "AAAA-MM". */
export function diasNoMes(mes: string): number {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

/** Dia da semana (0 = domingo) de "AAAA-MM-DD". */
export function diaDaSemana(data: string): number {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

/** Confere se "AAAA-MM-DD" existe de verdade no calendário (31/02 não existe). */
export function dataValida(data: string): boolean {
  if (!DATA_RE.test(data)) return false;
  const [a, m, d] = data.split("-").map(Number);
  return d <= diasNoMes(`${a}-${String(m).padStart(2, "0")}`);
}

export interface ResultadoAplicacao {
  ligados: number;
  desligados: number;
  leadsDistribuidos: number;
}

/**
 * Aplica a escala de `data` ao plantão real das equipes que têm escala nesse dia.
 * `equipeIds` limita a algumas equipes (usado quando o gestor salva a escala de hoje).
 */
export async function aplicarEscala(
  admin: AdminClient,
  imobiliariaId: string,
  data: string,
  opcoes: { equipeIds?: string[]; usuarioId?: string | null } = {}
): Promise<ResultadoAplicacao> {
  const resultado: ResultadoAplicacao = { ligados: 0, desligados: 0, leadsDistribuidos: 0 };

  let consulta = admin
    .from("escala_plantao")
    .select("equipe_id, corretor_id")
    .eq("imobiliaria_id", imobiliariaId)
    .eq("data", data);
  if (opcoes.equipeIds) consulta = consulta.in("equipe_id", opcoes.equipeIds);
  const { data: linhas, error } = await consulta;
  if (error) {
    if (funcaoAusente(error)) return resultado;
    throw new Error(`escala_plantao: ${error.message}`);
  }

  const escalados = new Set<string>();
  const equipes = new Set<string>();
  for (const l of (linhas ?? []) as { equipe_id: string; corretor_id: string }[]) {
    escalados.add(String(l.corretor_id));
    equipes.add(String(l.equipe_id));
  }
  if (equipes.size === 0) return resultado;

  const { data: corretores, error: erroCorretores } = await admin
    .from("corretores")
    .select("id, em_plantao")
    .eq("imobiliaria_id", imobiliariaId)
    .eq("ativo", true)
    .in("equipe_id", Array.from(equipes));
  if (erroCorretores) throw new Error(`corretores: ${erroCorretores.message}`);

  const lista = (corretores ?? []) as { id: string; em_plantao: boolean | null }[];
  const desligar = lista.filter((c) => c.em_plantao && !escalados.has(String(c.id)));
  const ligar = lista.filter((c) => !c.em_plantao && escalados.has(String(c.id)));

  const definir = (corretorId: string, emPlantao: boolean) =>
    admin.rpc("definir_plantao_corretor", {
      p: {
        imobiliaria_id: imobiliariaId,
        corretor_id: corretorId,
        em_plantao: emPlantao,
        usuario_id: opcoes.usuarioId ?? null,
      },
    });

  // Primeiro tira quem sai; depois liga quem entra (ao ligar, a fila da equipe
  // é distribuída, e assim só vai para quem está na escala do dia).
  for (const c of desligar) {
    const { error: e } = await definir(String(c.id), false);
    if (e) console.error("[escala] desligar plantão:", c.id, e.code, e.message);
    else resultado.desligados++;
  }

  const avisar: string[] = [];
  for (const c of ligar) {
    const { data: r, error: e } = await definir(String(c.id), true);
    if (e) {
      console.error("[escala] ligar plantão:", c.id, e.code, e.message);
      continue;
    }
    resultado.ligados++;
    const fila = (r as { fila?: { distribuidos?: number; atribuicoes?: unknown } | null } | null)?.fila;
    if (fila) {
      resultado.leadsDistribuidos += Number(fila.distribuidos ?? 0);
      avisar.push(...corretoresDasAtribuicoes(fila.atribuicoes));
    }
  }

  if (avisar.length > 0) {
    try {
      await notificarAtribuicoes(admin, imobiliariaId, avisar);
    } catch (err) {
      console.error("[escala] notificação:", err instanceof Error ? err.message : "erro");
    }
  }

  return resultado;
}

// Imobiliárias que esta instância do servidor já conferiu hoje (evita ir ao banco a cada página).
const viradaConferida = new Map<string, string>();

/**
 * Troca diária do plantão conforme a escala. Pode ser chamada à vontade:
 * só o primeiro pedido do dia (no banco todo) faz a troca. Nunca lança erro.
 */
export async function viradaDiariaEscala(
  imobiliariaId: string | null | undefined,
  admin?: AdminClient
): Promise<void> {
  if (!hasSupabaseEnv || !imobiliariaId) return;
  const hoje = hojeBrasilia();
  if (viradaConferida.get(imobiliariaId) === hoje) return;

  try {
    const adm = admin ?? createSupabaseAdmin();
    const { data, error } = await adm.rpc("reivindicar_virada_escala", {
      p_imobiliaria_id: imobiliariaId,
      p_data: hoje,
    });
    if (error) {
      // Migration 013 ainda não aplicada: não há escala para aplicar.
      if (funcaoAusente(error)) viradaConferida.set(imobiliariaId, hoje);
      else console.error("[escala] virada diária:", error.code, error.message);
      return;
    }
    viradaConferida.set(imobiliariaId, hoje);
    if (data === true) {
      const r = await aplicarEscala(adm, imobiliariaId, hoje);
      if (r.ligados || r.desligados) {
        console.info(`[escala] virada ${hoje}: ${r.ligados} entraram, ${r.desligados} saíram do plantão.`);
      }
    }
  } catch (err) {
    console.error("[escala] virada diária:", err instanceof Error ? err.message : "erro");
  }
}
