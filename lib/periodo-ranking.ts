// Período do Ranking VGV: mensal, trimestral ou anual (lido da URL).
// Ex.: /ranking?periodo=mes&ano=2026&mes=12
//      /ranking?periodo=trimestre&ano=2026&tri=4
//      /ranking?periodo=ano&ano=2026
// Datas no horário de Brasília. Uma venda entra no período pela data em
// que o gestor a concluiu (vendas.concluida_em); sem ela, pela data da venda.

import type { Venda } from "./types";

export type TipoPeriodo = "mes" | "trimestre" | "ano";

export interface PeriodoRanking {
  tipo: TipoPeriodo;
  ano: number;
  /** Mês (1 a 12) no mensal, trimestre (1 a 4) no trimestral, 0 no anual */
  numero: number;
}

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export const ROTULO_TIPO: Record<TipoPeriodo, string> = {
  mes: "Mensal",
  trimestre: "Trimestral",
  ano: "Anual",
};

const ANO_MINIMO = 2020;

type Params = Record<string, string | string[] | undefined>;

function um(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v ?? "").trim();
}

/** Ano e mês de hoje em Brasília */
export function hojeSP(): { ano: number; mes: number } {
  const [ano, mes] = new Date()
    .toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" })
    .split("-")
    .map(Number);
  return { ano, mes };
}

const trimestreDoMes = (mes: number) => Math.ceil(mes / 3);

/** Período que contém hoje */
export function periodoAtual(tipo: TipoPeriodo): PeriodoRanking {
  const { ano, mes } = hojeSP();
  if (tipo === "mes") return { tipo, ano, numero: mes };
  if (tipo === "trimestre") return { tipo, ano, numero: trimestreDoMes(mes) };
  return { tipo, ano, numero: 0 };
}

/** Compara dois períodos do mesmo tipo: negativo se a vem antes de b */
function comparar(a: PeriodoRanking, b: PeriodoRanking): number {
  return a.ano !== b.ano ? a.ano - b.ano : a.numero - b.numero;
}

export function ehFuturo(p: PeriodoRanking): boolean {
  return comparar(p, periodoAtual(p.tipo)) > 0;
}

export function lerPeriodo(sp: Params): PeriodoRanking {
  const tipoUrl = um(sp.periodo);
  const tipo: TipoPeriodo = tipoUrl === "trimestre" || tipoUrl === "ano" ? tipoUrl : "mes";
  const atual = periodoAtual(tipo);

  const ano = Number.parseInt(um(sp.ano), 10);
  if (!Number.isFinite(ano) || ano < ANO_MINIMO || ano > atual.ano) return atual;

  let numero = 0;
  if (tipo === "mes") {
    numero = Number.parseInt(um(sp.mes), 10);
    if (!Number.isFinite(numero) || numero < 1 || numero > 12) return atual;
  } else if (tipo === "trimestre") {
    numero = Number.parseInt(um(sp.tri), 10);
    if (!Number.isFinite(numero) || numero < 1 || numero > 4) return atual;
  }

  const p: PeriodoRanking = { tipo, ano, numero };
  return ehFuturo(p) ? atual : p;
}

/** Anterior (-1) ou seguinte (+1) do mesmo tipo */
export function vizinho(p: PeriodoRanking, delta: 1 | -1): PeriodoRanking {
  if (p.tipo === "ano") return { ...p, ano: p.ano + delta };
  const total = p.tipo === "mes" ? 12 : 4;
  let numero = p.numero + delta;
  let ano = p.ano;
  if (numero < 1) {
    numero = total;
    ano -= 1;
  } else if (numero > total) {
    numero = 1;
    ano += 1;
  }
  return { ...p, ano, numero };
}

export function temAnterior(p: PeriodoRanking): boolean {
  return vizinho(p, -1).ano >= ANO_MINIMO;
}

/** Troca o tipo mantendo a época que está na tela (ex.: dez/2026 → 4º tri/2026 → 2026) */
export function converter(p: PeriodoRanking, tipo: TipoPeriodo): PeriodoRanking {
  if (p.tipo === tipo) return p;
  const hoje = hojeSP();
  // Mês de referência do período que está na tela
  let mesRef: number;
  if (p.tipo === "mes") mesRef = p.numero;
  else if (p.tipo === "trimestre") {
    const ultimo = p.numero * 3;
    const doTri = p.ano === hoje.ano && trimestreDoMes(hoje.mes) === p.numero;
    mesRef = doTri ? hoje.mes : ultimo;
  } else mesRef = p.ano === hoje.ano ? hoje.mes : 12;

  if (tipo === "mes") return { tipo, ano: p.ano, numero: mesRef };
  if (tipo === "trimestre") return { tipo, ano: p.ano, numero: trimestreDoMes(mesRef) };
  return { tipo, ano: p.ano, numero: 0 };
}

export function rotuloPeriodo(p: PeriodoRanking): string {
  if (p.tipo === "mes") return `${MESES[p.numero - 1]} de ${p.ano}`;
  if (p.tipo === "trimestre") {
    const ini = MESES_CURTOS[(p.numero - 1) * 3];
    const fim = MESES_CURTOS[p.numero * 3 - 1];
    return `${p.numero}º trimestre de ${p.ano} (${ini} a ${fim})`;
  }
  return String(p.ano);
}

/** Para usar no meio da frase: "em dezembro de 2026", "no 4º trimestre de 2026 (out a dez)", "em 2026" */
export function noPeriodo(p: PeriodoRanking): string {
  return `${p.tipo === "trimestre" ? "no" : "em"} ${rotuloPeriodo(p)}`;
}

/** Data (AAAA-MM-DD, Brasília) em que a venda conta no ranking */
export function dataDaVenda(v: Venda): string {
  const bruto = v.concluidaEm || v.fechadoEm;
  if (/^\d{4}-\d{2}-\d{2}$/.test(bruto)) return bruto;
  const d = new Date(bruto);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
}

export function vendaNoPeriodo(v: Venda, p: PeriodoRanking): boolean {
  const data = dataDaVenda(v);
  if (!data) return false;
  const [ano, mes] = data.split("-").map(Number);
  if (ano !== p.ano) return false;
  if (p.tipo === "mes") return mes === p.numero;
  if (p.tipo === "trimestre") return trimestreDoMes(mes) === p.numero;
  return true;
}

export function urlRanking(p: PeriodoRanking, equipe?: string | null): string {
  const q = new URLSearchParams();
  q.set("periodo", p.tipo);
  q.set("ano", String(p.ano));
  if (p.tipo === "mes") q.set("mes", String(p.numero));
  if (p.tipo === "trimestre") q.set("tri", String(p.numero));
  if (equipe) q.set("equipe", equipe);
  return `/ranking?${q.toString()}`;
}
