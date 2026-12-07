"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CorretorCalendario } from "@/lib/calendario-dados";
import { mensagemEscala } from "./mensagens";

const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function diasDoMes(mes: string): string[] {
  const [a, m] = mes.split("-").map(Number);
  const total = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return Array.from({ length: total }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`);
}

function diaDaSemana(data: string): number {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

/** Quantos meses aparecem para escolher, a partir do mês aberto. */
const MESES_OPCOES = 12;

/** "2026-12" + 1 → "2027-01" */
function somarMeses(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  const total = a * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** "2027-11" → "nov/2027" */
function mesCurto(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  const nome = new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" });
  return `${nome.replace(".", "")}/${a}`;
}

/**
 * "Montar o mês": o gestor marca quem fica de plantão em cada dia da semana,
 * escolhe em quais meses (o aberto e os 11 seguintes) e a escala é aplicada
 * a todos os dias desses meses, de hoje em diante.
 */
export function MontarMesModal({
  mes,
  nomeMes,
  hoje,
  equipeId,
  corretores,
  escala,
}: {
  mes: string;
  nomeMes: string;
  hoje: string;
  equipeId: string;
  corretores: CorretorCalendario[];
  escala: Record<string, string[]>;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [semana, setSemana] = useState<Set<string>[]>(() => Array.from({ length: 7 }, () => new Set<string>()));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [escolhidos, setEscolhidos] = useState<Set<string>>(() => new Set([mes]));

  const diasDesteMes = diasDoMes(mes).filter((d) => d >= hoje);
  if (diasDesteMes.length === 0) return null;

  const opcoesMeses = Array.from({ length: MESES_OPCOES }, (_, k) => somarMeses(mes, k));
  const mesesEscolhidos = opcoesMeses.filter((m) => escolhidos.has(m));
  const diasAfetados = mesesEscolhidos.flatMap((m) => diasDoMes(m)).filter((d) => d >= hoje);
  const nomeDoEscolhido = (m: string) => (m === mes ? nomeMes.toLowerCase() : mesCurto(m));

  function alternarMes(m: string) {
    setEscolhidos((atual) => {
      const novo = new Set(atual);
      if (novo.has(m)) novo.delete(m);
      else novo.add(m);
      return novo;
    });
  }

  function abrir() {
    // Começa com a escala que já existe: para cada dia da semana, o primeiro dia
    // do mês (de hoje em diante) que cai nele.
    const ativos = new Set(corretores.map((c) => c.id));
    const inicial = Array.from({ length: 7 }, () => new Set<string>());
    const preenchido = new Set<number>();
    for (const d of diasDesteMes) {
      const w = diaDaSemana(d);
      if (preenchido.has(w)) continue;
      preenchido.add(w);
      for (const id of escala[d] ?? []) if (ativos.has(id)) inicial[w].add(id);
    }
    setSemana(inicial);
    setEscolhidos(new Set([mes]));
    setErro(null);
    setAberto(true);
  }

  function alternar(w: number, id: string) {
    setSemana((atual) =>
      atual.map((s, i) => {
        if (i !== w) return s;
        const novo = new Set(s);
        if (novo.has(id)) novo.delete(id);
        else novo.add(id);
        return novo;
      })
    );
  }

  function desmarcarTudo() {
    setSemana(Array.from({ length: 7 }, () => new Set<string>()));
  }

  const totalMarcados = semana.reduce((n, s) => n + s.size, 0);

  async function salvar() {
    setErro(null);
    if (mesesEscolhidos.length === 0) {
      setErro("Escolha pelo menos um mês.");
      return;
    }
    setSalvando(true);
    try {
      const res = await fetch("/api/escala", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acao: "montar_mes",
          equipe_id: equipeId,
          meses: mesesEscolhidos,
          semana: semana.map((s) => Array.from(s)),
        }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(mensagemEscala(r.erro));
        return;
      }
      setAberto(false);
      router.refresh();
    } catch {
      setErro(mensagemEscala("erro_rede"));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        className="inline-flex items-center gap-1.5 rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
        Montar o mês
      </button>

      {aberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Montar o mês">
          <div className="absolute inset-0 bg-black/60" onClick={() => !salvando && setAberto(false)} aria-hidden="true" />
          <div className="relative max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-base-border bg-base-surface text-left shadow-card">
            <div className="flex items-center justify-between border-b border-base-border px-5 py-4">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-ink">Montar o plantão</h2>
                <p className="text-xs text-ink-muted">
                  Marque quem fica de plantão em cada dia da semana e escolha os meses.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !salvando && setAberto(false)}
                className="rounded-lg p-1 text-ink-faint hover:text-ink"
                aria-label="Fechar"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="space-y-4 p-5">
              {erro && (
                <div className="rounded-xl border border-loss/30 bg-loss/10 px-4 py-3 text-sm text-loss">{erro}</div>
              )}

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-ink-muted">Aplicar nos meses</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEscolhidos(new Set(opcoesMeses))}
                      disabled={salvando || mesesEscolhidos.length === MESES_OPCOES}
                      className="rounded-lg border border-base-border px-2.5 py-1 text-xs text-ink-muted hover:text-ink disabled:opacity-50"
                    >
                      Marcar os 12
                    </button>
                    <button
                      type="button"
                      onClick={() => setEscolhidos(new Set())}
                      disabled={salvando || mesesEscolhidos.length === 0}
                      className="rounded-lg border border-base-border px-2.5 py-1 text-xs text-ink-muted hover:text-ink disabled:opacity-50"
                    >
                      Limpar meses
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-label="Meses">
                  {opcoesMeses.map((m) => {
                    const ativo = escolhidos.has(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={ativo}
                        onClick={() => alternarMes(m)}
                        disabled={salvando}
                        className={`tnum rounded-xl border px-2 py-2 text-sm transition-colors ${
                          ativo
                            ? "border-action bg-action/15 font-medium text-ink"
                            : "border-base-border text-ink-muted hover:text-ink"
                        }`}
                      >
                        {mesCurto(m)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <p className="tnum text-xs text-ink-muted">
                  {totalMarcados === 0
                    ? "Nenhum quadrinho marcado"
                    : `${totalMarcados} ${totalMarcados === 1 ? "quadrinho marcado" : "quadrinhos marcados"}`}
                </p>
                <button
                  type="button"
                  onClick={desmarcarTudo}
                  disabled={salvando || totalMarcados === 0}
                  className="rounded-lg border border-base-border px-3 py-1.5 text-xs font-medium text-ink-muted hover:text-ink disabled:opacity-50"
                >
                  Desmarcar tudo
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-base-border">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="border-b border-base-border bg-base-raised/50">
                      <th className="px-3 py-2 text-left text-xs font-semibold text-ink-muted">Corretor</th>
                      {SEMANA.map((s) => (
                        <th key={s} className="px-1 py-2 text-center text-xs font-semibold text-ink-muted">{s}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {corretores.map((c) => (
                      <tr key={c.id} className="border-b border-base-border/60 last:border-0">
                        <td className="max-w-[180px] truncate px-3 py-2 text-ink">{c.nome}</td>
                        {SEMANA.map((s, w) => (
                          <td key={s} className="px-1 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={semana[w].has(c.id)}
                              onChange={() => alternar(w, c.id)}
                              disabled={salvando}
                              aria-label={`${c.nome} de plantão às ${s}`}
                              className="h-4 w-4 accent-action"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr className="bg-base-raised/30">
                      <td className="px-3 py-2 text-xs text-ink-faint">Total no dia</td>
                      {semana.map((s, w) => (
                        <td key={w} className={`tnum px-1 py-2 text-center text-xs font-semibold ${s.size === 0 ? "text-warn" : "text-win"}`}>
                          {s.size}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>

              <p className="text-xs text-ink-muted">
                {mesesEscolhidos.length === 0 ? (
                  <span className="text-warn">Escolha pelo menos um mês.</span>
                ) : (
                  <>
                    Vale para {diasAfetados.length} {diasAfetados.length === 1 ? "dia" : "dias"} (
                    {mesesEscolhidos.map(nomeDoEscolhido).join(", ")}), de hoje em diante, e substitui a escala desses
                    dias, inclusive trocas já feitas. Dia da semana sem ninguém marcado fica sem escala. Depois você
                    ainda pode ajustar qualquer dia e fazer trocas.
                  </>
                )}
              </p>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAberto(false)}
                  disabled={salvando}
                  className="flex-1 rounded-xl border border-base-border px-4 py-2 text-sm text-ink-muted hover:text-ink"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={salvar}
                  disabled={salvando || mesesEscolhidos.length === 0}
                  className="flex-1 rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90 disabled:opacity-60"
                >
                  {salvando
                    ? "Aplicando…"
                    : mesesEscolhidos.length === 1
                      ? `Aplicar em ${nomeDoEscolhido(mesesEscolhidos[0])}`
                      : `Aplicar em ${mesesEscolhidos.length} meses`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
