"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CorretorCalendario } from "@/lib/calendario-dados";
import { mensagemEscala } from "./mensagens";

const campo =
  "w-full rounded-xl border border-base-border bg-base-raised px-3 py-2 text-sm text-ink focus:border-action focus:outline-none disabled:opacity-60";
const rotuloCls = "mb-1.5 block text-xs font-medium text-ink-muted";

type Modo = "ver" | "editar" | "trocar";

function Pessoa({ c, ligado }: { c: CorretorCalendario; ligado: boolean }) {
  return (
    <li className="flex items-center gap-2.5 py-1.5">
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
          ligado ? "bg-win/15 text-win ring-1 ring-win/40" : "bg-base-raised text-ink-faint ring-1 ring-base-border"
        }`}
        aria-hidden
      >
        {c.iniciais}
      </span>
      <span className={`truncate text-sm ${ligado ? "font-medium text-ink" : "text-ink-muted"}`}>{c.nome}</span>
    </li>
  );
}

export function PainelDia({
  data,
  rotulo,
  hoje,
  podeEditar,
  equipeId,
  corretores,
  escalados,
  rolarAoAbrir = false,
}: {
  data: string;
  rotulo: string;
  hoje: string;
  podeEditar: boolean;
  equipeId: string;
  corretores: CorretorCalendario[];
  escalados: string[];
  rolarAoAbrir?: boolean;
}) {
  const router = useRouter();
  const caixaRef = useRef<HTMLDivElement>(null);

  // No celular o painel fica embaixo da grade: ao tocar num dia, rola até ele.
  useEffect(() => {
    if (rolarAoAbrir && window.matchMedia("(max-width: 1023px)").matches) {
      caixaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [rolarAoAbrir]);
  const [modo, setModo] = useState<Modo>("ver");
  const [marcados, setMarcados] = useState<Set<string>>(new Set(escalados));
  const [sai, setSai] = useState("");
  const [entra, setEntra] = useState("");
  const [comVolta, setComVolta] = useState(false);
  const [dataVolta, setDataVolta] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const escaladosSet = new Set(escalados);
  const dePlantao = corretores.filter((c) => escaladosSet.has(c.id));
  const fora = corretores.filter((c) => !escaladosSet.has(c.id));
  const passado = data < hoje;
  const ehHoje = data === hoje;
  const editavel = podeEditar && !passado;

  // Hoje: avisa se alguém ligou/desligou o plantão na mão e ficou diferente da escala
  const diferenteDaEscala =
    ehHoje && escalados.length > 0 && corretores.some((c) => c.emPlantaoAgora !== escaladosSet.has(c.id));

  function abrir(m: Modo) {
    setErro(null);
    setAviso(null);
    setMarcados(new Set(escalados));
    setSai("");
    setEntra("");
    setComVolta(false);
    setDataVolta("");
    setModo(m);
  }

  async function enviar(corpo: Record<string, unknown>, sucesso: string) {
    setErro(null);
    setSalvando(true);
    try {
      const res = await fetch("/api/escala", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ equipe_id: equipeId, ...corpo }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(mensagemEscala(r.erro));
        return;
      }
      const agora = r.agora as { ligados?: number; desligados?: number } | null;
      const mudouAgora = agora && ((agora.ligados ?? 0) > 0 || (agora.desligados ?? 0) > 0);
      setAviso(mudouAgora ? `${sucesso} O plantão de agora já foi atualizado.` : sucesso);
      setModo("ver");
      router.refresh();
    } catch {
      setErro(mensagemEscala("erro_rede"));
    } finally {
      setSalvando(false);
    }
  }

  function alternar(id: string) {
    setMarcados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  return (
    <div
      ref={caixaRef}
      className="scroll-mt-4 rounded-2xl border border-base-border bg-base-surface shadow-card lg:sticky lg:top-4 lg:self-start"
    >
      <div className="border-b border-base-border px-5 py-4">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-base font-semibold text-ink">{rotulo}</h2>
          {ehHoje && <span className="rounded-full bg-action/15 px-2 py-0.5 text-[10px] font-semibold text-action">Hoje</span>}
        </div>
        <p className="mt-0.5 text-xs text-ink-muted">
          {escalados.length === 0
            ? "Ninguém escalado neste dia."
            : `${dePlantao.length} de plantão · ${fora.length} fora do plantão`}
        </p>
      </div>

      <div className="space-y-4 p-5">
        {aviso && (
          <div className="rounded-xl border border-win/30 bg-win/10 px-4 py-3 text-sm text-win">{aviso}</div>
        )}
        {erro && (
          <div className="rounded-xl border border-loss/30 bg-loss/10 px-4 py-3 text-sm text-loss">{erro}</div>
        )}

        {modo === "ver" && (
          <>
            <div>
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-win">De plantão</div>
              {dePlantao.length > 0 ? (
                <ul>{dePlantao.map((c) => <Pessoa key={c.id} c={c} ligado />)}</ul>
              ) : (
                <p className="py-1 text-sm text-ink-faint">
                  Ninguém. {editavel ? "Use “Editar plantão do dia” para escalar." : ""}
                </p>
              )}
            </div>
            <div>
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-faint">Fora do plantão</div>
              {fora.length > 0 ? (
                <ul>{fora.map((c) => <Pessoa key={c.id} c={c} ligado={false} />)}</ul>
              ) : (
                <p className="py-1 text-sm text-ink-faint">Todos os corretores estão de plantão.</p>
              )}
            </div>

            {diferenteDaEscala && (
              <p className="rounded-xl border border-warn/30 bg-warn/10 px-3 py-2 text-xs text-ink-muted">
                O plantão de agora foi alterado na tela Corretores e está diferente da escala de hoje.
              </p>
            )}

            {editavel && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => abrir("editar")}
                  className="flex-1 rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90"
                >
                  Editar plantão do dia
                </button>
                {dePlantao.length > 0 && fora.length > 0 && (
                  <button
                    type="button"
                    onClick={() => abrir("trocar")}
                    className="flex-1 rounded-xl border border-base-border bg-base-raised px-4 py-2 text-sm font-medium text-ink hover:border-action"
                  >
                    Trocar plantão
                  </button>
                )}
              </div>
            )}
            {passado && podeEditar && (
              <p className="text-xs text-ink-faint">Este dia já passou: só consulta.</p>
            )}
          </>
        )}

        {modo === "editar" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              enviar({ acao: "definir_dia", data, corretor_ids: Array.from(marcados) }, "Plantão do dia salvo.");
            }}
            className="space-y-3"
          >
            <p className="text-xs text-ink-muted">Marque quem fica de plantão neste dia.</p>
            <ul className="max-h-80 space-y-1 overflow-y-auto">
              {corretores.map((c) => (
                <li key={c.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-base-raised">
                    <input
                      type="checkbox"
                      checked={marcados.has(c.id)}
                      onChange={() => alternar(c.id)}
                      disabled={salvando}
                      className="h-4 w-4 accent-action"
                    />
                    <span className="text-sm text-ink">{c.nome}</span>
                  </label>
                </li>
              ))}
            </ul>
            {ehHoje && (
              <p className="text-xs text-ink-faint">É hoje: ao salvar, o plantão de agora já muda.</p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setModo("ver")}
                disabled={salvando}
                className="flex-1 rounded-xl border border-base-border px-4 py-2 text-sm text-ink-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="flex-1 rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90 disabled:opacity-60"
              >
                {salvando ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </form>
        )}

        {modo === "trocar" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!sai || !entra) {
                setErro("Escolha quem sai e quem entra no plantão.");
                return;
              }
              if (comVolta && !dataVolta) {
                setErro("Escolha o dia em que o plantão é devolvido.");
                return;
              }
              enviar(
                { acao: "trocar", data, sai_id: sai, entra_id: entra, data_volta: comVolta ? dataVolta : undefined },
                "Troca feita."
              );
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="sai" className={rotuloCls}>Quem sai do plantão neste dia</label>
              <select id="sai" value={sai} onChange={(e) => setSai(e.target.value)} disabled={salvando} className={campo}>
                <option value="">Escolha…</option>
                {dePlantao.map((c) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="entra" className={rotuloCls}>Quem entra no lugar</label>
              <select id="entra" value={entra} onChange={(e) => setEntra(e.target.value)} disabled={salvando} className={campo}>
                <option value="">Escolha…</option>
                {fora.map((c) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
            </div>
            <label className="flex items-start gap-2 text-sm text-ink-muted">
              <input
                type="checkbox"
                checked={comVolta}
                onChange={(e) => setComVolta(e.target.checked)}
                disabled={salvando}
                className="mt-0.5 h-4 w-4 accent-action"
              />
              <span>Quem sai assume o plantão de quem entra em outro dia</span>
            </label>
            {comVolta && (
              <div>
                <label htmlFor="volta" className={rotuloCls}>Dia em que eles trocam de volta</label>
                <input
                  id="volta"
                  type="date"
                  min={hoje}
                  value={dataVolta}
                  onChange={(e) => setDataVolta(e.target.value)}
                  disabled={salvando}
                  className={campo}
                />
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setModo("ver")}
                disabled={salvando}
                className="flex-1 rounded-xl border border-base-border px-4 py-2 text-sm text-ink-muted hover:text-ink"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="flex-1 rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90 disabled:opacity-60"
              >
                {salvando ? "Trocando…" : "Fazer troca"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
