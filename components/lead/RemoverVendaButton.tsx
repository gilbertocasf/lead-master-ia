"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Remove uma venda lançada por engano (administrador e gestor).
export function RemoverVendaButton({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function remover() {
    setLoading(true);
    setErro(null);
    try {
      const res = await fetch(`/api/leads/${leadId}/venda`, { method: "DELETE" });
      if (!res.ok) {
        setErro("Não foi possível remover. Tente novamente.");
        return;
      }
      setConfirmando(false);
      router.refresh();
    } catch {
      setErro("Erro de conexão.");
    } finally {
      setLoading(false);
    }
  }

  if (!confirmando) {
    return (
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-faint hover:text-loss"
      >
        Remover venda
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-ink-muted">Remover do ranking e do VGV?</span>
      <button
        type="button"
        onClick={remover}
        disabled={loading}
        className="rounded-lg bg-loss/15 px-3 py-1.5 text-xs font-medium text-loss hover:bg-loss/25 disabled:opacity-60"
      >
        {loading ? "Removendo…" : "Sim, remover"}
      </button>
      <button
        type="button"
        onClick={() => setConfirmando(false)}
        disabled={loading}
        className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
      >
        Cancelar
      </button>
      {erro && <span className="w-full text-xs text-loss">{erro}</span>}
    </div>
  );
}
