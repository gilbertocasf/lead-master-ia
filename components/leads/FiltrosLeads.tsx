import Link from "next/link";
import { STATUS_LABEL, TODOS_STATUS, type LeadStatus } from "@/lib/types";
import { type FiltroLeads, temFiltro, urlLeads } from "@/lib/filtro-leads";

const STATUS: LeadStatus[] = TODOS_STATUS;

interface Opcao {
  id: string;
  nome: string;
}

// Formulário simples (GET): funciona sem JavaScript e mantém os filtros na URL,
// então dá para compartilhar o link de uma busca.
export function FiltrosLeads({
  filtro,
  equipes,
  corretores,
}: {
  filtro: FiltroLeads;
  equipes?: Opcao[];
  corretores?: Opcao[];
}) {
  const campo =
    "w-full rounded-xl border border-base-border bg-base-raised px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-action focus:outline-none";
  const rotulo = "mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-faint";

  return (
    <form
      method="get"
      action="/leads"
      className="grid grid-cols-1 gap-3 border-b border-base-border p-5 sm:grid-cols-2 lg:grid-cols-6"
    >
      <div className="sm:col-span-2 lg:col-span-2">
        <label htmlFor="filtro-q" className={rotulo}>
          Buscar
        </label>
        <input
          id="filtro-q"
          name="q"
          defaultValue={filtro.q}
          placeholder="Nome ou telefone"
          className={campo}
        />
      </div>

      <div>
        <label htmlFor="filtro-status" className={rotulo}>
          Status
        </label>
        <select id="filtro-status" name="status" defaultValue={filtro.status} className={campo}>
          <option value="">Todos</option>
          {STATUS.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </div>

      {equipes && equipes.length > 1 && (
        <div>
          <label htmlFor="filtro-equipe" className={rotulo}>
            Equipe
          </label>
          <select id="filtro-equipe" name="equipe" defaultValue={filtro.equipe} className={campo}>
            <option value="">Todas</option>
            {equipes.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
        </div>
      )}

      {corretores && (
        <div>
          <label htmlFor="filtro-corretor" className={rotulo}>
            Corretor
          </label>
          <select id="filtro-corretor" name="corretor" defaultValue={filtro.corretor} className={campo}>
            <option value="">Todos</option>
            <option value="sem">Sem corretor</option>
            {corretores.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label htmlFor="filtro-periodo" className={rotulo}>
          Entrada
        </label>
        <select id="filtro-periodo" name="periodo" defaultValue={filtro.periodo} className={campo}>
          <option value="">Qualquer data</option>
          <option value="hoje">Hoje</option>
          <option value="7">Últimos 7 dias</option>
          <option value="30">Últimos 30 dias</option>
          <option value="90">Últimos 90 dias</option>
          <option value="180">Últimos 6 meses</option>
          <option value="365">Último ano (12 meses)</option>
        </select>
      </div>

      <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-6">
        <button
          type="submit"
          className="rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90"
        >
          Filtrar
        </button>
        {temFiltro(filtro) && (
          <Link
            href={urlLeads(filtro, { q: "", status: "", equipe: "", corretor: "", periodo: "", pagina: 1 })}
            className="rounded-xl border border-base-border px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink"
          >
            Limpar filtros
          </Link>
        )}
      </div>
    </form>
  );
}

export function Paginacao({
  filtro,
  pagina,
  totalPaginas,
  total,
  de,
  ate,
}: {
  filtro: FiltroLeads;
  pagina: number;
  totalPaginas: number;
  total: number;
  de: number;
  ate: number;
}) {
  if (total === 0) return null;
  const botao =
    "rounded-lg border border-base-border px-3 py-1.5 text-xs font-medium text-ink-muted hover:border-action hover:text-action";
  const desabilitado =
    "rounded-lg border border-base-border px-3 py-1.5 text-xs font-medium text-ink-faint opacity-50";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-base-border px-5 py-3">
      <span className="tnum text-xs text-ink-faint">
        Mostrando {de}–{ate} de {total}
      </span>
      {totalPaginas > 1 && (
        <div className="flex items-center gap-2">
          {pagina > 1 ? (
            <Link href={urlLeads(filtro, { pagina: pagina - 1 })} className={botao}>
              Anterior
            </Link>
          ) : (
            <span className={desabilitado}>Anterior</span>
          )}
          <span className="tnum text-xs text-ink-muted">
            Página {pagina} de {totalPaginas}
          </span>
          {pagina < totalPaginas ? (
            <Link href={urlLeads(filtro, { pagina: pagina + 1 })} className={botao}>
              Próxima
            </Link>
          ) : (
            <span className={desabilitado}>Próxima</span>
          )}
        </div>
      )}
    </div>
  );
}
