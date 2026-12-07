"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { EstadoEtapa, EtapaChecklist } from "@/lib/checklist";

const MENSAGENS: Record<string, string> = {
  fora_de_ordem: "Marque as etapas na ordem: conclua a anterior primeiro.",
  desmarcar_fora_de_ordem: "Desmarque primeiro as etapas que vêm depois.",
  ja_marcada: "Essa etapa já estava marcada. A página foi atualizada.",
  ja_desmarcada: "Essa etapa já estava desmarcada. A página foi atualizada.",
  sem_permissao: "Você não pode alterar o checklist deste lead.",
  nao_autenticado: "Sua sessão expirou. Entre novamente.",
  erro_rede: "Sem conexão com o servidor. Confira a internet e tente de novo.",
};

const mensagem = (codigo: unknown) =>
  (typeof codigo === "string" && MENSAGENS[codigo]) || "Não foi possível salvar. Tente novamente.";

function quandoCurto(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

/**
 * Checklist da venda: etapas marcadas na ordem. Só a próxima etapa pode ser
 * marcada e só a última marcada pode ser desmarcada (o servidor confere).
 */
export function ChecklistVenda({
  leadId,
  etapas,
  podeMarcar,
}: {
  leadId: string;
  etapas: EstadoEtapa[];
  podeMarcar: boolean;
}) {
  const router = useRouter();
  const [salvando, setSalvando] = useState<EtapaChecklist | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const feitas = etapas.filter((e) => e.marcado).length;
  const proxima = etapas.findIndex((e) => !e.marcado);
  const ultimaMarcada = proxima === -1 ? etapas.length - 1 : proxima - 1;

  async function alternar(etapa: EstadoEtapa) {
    setErro(null);
    setSalvando(etapa.id);
    try {
      const res = await fetch(`/api/leads/${leadId}/checklist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ etapa: etapa.id, marcado: !etapa.marcado }),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(mensagem(r.erro));
        if (res.status === 409) router.refresh();
        return;
      }
      router.refresh();
    } catch {
      setErro(mensagem("erro_rede"));
    } finally {
      setSalvando(null);
    }
  }

  return (
    <div className="p-5">
      <div className="mb-4">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-ink-muted">Progresso</span>
          <span className="tnum font-semibold text-ink">
            {feitas} de {etapas.length}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-base-raised">
          <div
            className="h-full rounded-full bg-win transition-all"
            style={{ width: `${(feitas / etapas.length) * 100}%` }}
          />
        </div>
      </div>

      {erro && (
        <div className="mb-3 rounded-xl border border-loss/30 bg-loss/10 px-3 py-2 text-xs text-loss">{erro}</div>
      )}

      <ol className="space-y-1">
        {etapas.map((etapa, i) => {
          // Só a próxima pode ser marcada e só a última marcada pode ser desmarcada
          const liberada = podeMarcar && (i === proxima || i === ultimaMarcada);
          const ocupado = salvando !== null;
          return (
            <li key={etapa.id}>
              <label
                className={`flex items-start gap-3 rounded-xl px-2 py-2 ${
                  liberada && !ocupado ? "cursor-pointer hover:bg-base-raised/50" : "cursor-default"
                }`}
              >
                <input
                  type="checkbox"
                  checked={etapa.marcado}
                  onChange={() => alternar(etapa)}
                  disabled={!liberada || ocupado}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-win disabled:opacity-60"
                  aria-label={`${i + 1}. ${etapa.rotulo}`}
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-sm ${
                      etapa.marcado ? "font-medium text-ink" : i === proxima ? "text-ink" : "text-ink-muted"
                    }`}
                  >
                    <span className="tnum text-ink-faint">{i + 1}.</span> {etapa.rotulo}
                    {salvando === etapa.id && <span className="ml-2 text-xs text-ink-faint">salvando…</span>}
                  </span>
                  {etapa.marcado && etapa.quando && (
                    <span className="block text-[11px] text-ink-faint">
                      {quandoCurto(etapa.quando)}
                      {etapa.autor ? ` · ${etapa.autor}` : ""}
                    </span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ol>

      {podeMarcar && proxima !== -1 && (
        <p className="mt-3 text-[11px] text-ink-faint">
          Marque na ordem. Errou? Desmarque a última etapa marcada.
        </p>
      )}
      {proxima === -1 && (
        <p className="mt-3 rounded-xl bg-win/10 px-3 py-2 text-xs font-medium text-win">Todas as etapas concluídas.</p>
      )}
    </div>
  );
}
