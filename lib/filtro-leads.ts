// Busca, filtros e paginação da lista de leads (lidos da URL).
// Ex.: /leads?q=maria&status=visita&equipe=<id>&corretor=<id>&periodo=30&pagina=2

import { TODOS_STATUS, type Lead, type LeadStatus } from "./types";

export const POR_PAGINA = 50;

const STATUS: LeadStatus[] = TODOS_STATUS;
// Até 1 ano para trás (365 dias)
const PERIODOS = ["hoje", "7", "30", "90", "180", "365"] as const;

export interface FiltroLeads {
  q: string;
  status: LeadStatus | "";
  equipe: string;
  corretor: string; // id do corretor ou "sem" (sem corretor)
  periodo: (typeof PERIODOS)[number] | "";
  pagina: number;
}

type Params = Record<string, string | string[] | undefined>;

function um(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v ?? "").trim();
}

export function lerFiltro(sp: Params): FiltroLeads {
  const status = um(sp.status);
  const periodo = um(sp.periodo);
  const pagina = Number.parseInt(um(sp.pagina), 10);
  return {
    q: um(sp.q).slice(0, 100),
    status: STATUS.includes(status as LeadStatus) ? (status as LeadStatus) : "",
    equipe: um(sp.equipe),
    corretor: um(sp.corretor),
    periodo: (PERIODOS as readonly string[]).includes(periodo)
      ? (periodo as FiltroLeads["periodo"])
      : "",
    pagina: Number.isFinite(pagina) && pagina > 0 ? pagina : 1,
  };
}

export function temFiltro(f: FiltroLeads): boolean {
  return Boolean(f.q || f.status || f.equipe || f.corretor || f.periodo);
}

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function inicioDoPeriodo(periodo: FiltroLeads["periodo"]): number | null {
  if (!periodo) return null;
  if (periodo === "hoje") {
    // Meia-noite de hoje no horário de Brasília (UTC-3)
    const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
    return Date.parse(`${hoje}T00:00:00-03:00`);
  }
  return Date.now() - Number(periodo) * 24 * 60 * 60 * 1000;
}

export function aplicarFiltro(leads: Lead[], f: FiltroLeads): Lead[] {
  const termo = semAcento(f.q);
  const digitos = f.q.replace(/\D/g, "");
  const desde = inicioDoPeriodo(f.periodo);

  return leads.filter((l) => {
    if (f.status && l.status !== f.status) return false;
    if (f.equipe && l.equipeId !== f.equipe) return false;
    if (f.corretor === "sem" && l.corretorId !== null) return false;
    if (f.corretor && f.corretor !== "sem" && l.corretorId !== f.corretor) return false;
    if (desde !== null) {
      const t = Date.parse(l.criadoEm);
      if (Number.isNaN(t) || t < desde) return false;
    }
    if (termo) {
      const nomeOk = semAcento(l.nome).includes(termo);
      const telOk = digitos.length >= 3 && l.telefone.replace(/\D/g, "").includes(digitos);
      if (!nomeOk && !telOk) return false;
    }
    return true;
  });
}

export function paginar<T>(itens: T[], pagina: number) {
  const totalPaginas = Math.max(1, Math.ceil(itens.length / POR_PAGINA));
  const atual = Math.min(Math.max(1, pagina), totalPaginas);
  const inicio = (atual - 1) * POR_PAGINA;
  return {
    itens: itens.slice(inicio, inicio + POR_PAGINA),
    pagina: atual,
    totalPaginas,
    total: itens.length,
    de: itens.length === 0 ? 0 : inicio + 1,
    ate: Math.min(inicio + POR_PAGINA, itens.length),
  };
}

// Monta a URL mantendo os filtros e trocando só o que for passado
export function urlLeads(f: FiltroLeads, mudar: Partial<FiltroLeads> = {}): string {
  const final = { ...f, ...mudar };
  const p = new URLSearchParams();
  if (final.q) p.set("q", final.q);
  if (final.status) p.set("status", final.status);
  if (final.equipe) p.set("equipe", final.equipe);
  if (final.corretor) p.set("corretor", final.corretor);
  if (final.periodo) p.set("periodo", final.periodo);
  if (final.pagina > 1) p.set("pagina", String(final.pagina));
  const qs = p.toString();
  return qs ? `/leads?${qs}` : "/leads";
}
