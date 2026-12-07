"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/acessos/comum";

const MENSAGENS: Record<string, string> = {
  sem_permissao: "Só quem está atendendo este lead, o gestor da equipe ou o administrador pode excluir.",
  lead_nao_encontrado: "Este lead já foi excluído.",
  nao_autenticado: "Sua sessão expirou. Entre novamente.",
  supabase_nao_configurado: "No modo de demonstração nada é apagado.",
  venda_concluida_travada: "Venda concluída: só o gestor ou o administrador pode excluir.",
};

export function ExcluirLeadButton({ leadId, leadNome }: { leadId: string; leadNome: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function excluir() {
    setErro(null);
    setExcluindo(true);
    try {
      const res = await fetch(`/api/leads/${leadId}`, { method: "DELETE" });
      const r = await res.json().catch(() => ({}));
      if (!res.ok && r.erro !== "lead_nao_encontrado") {
        setErro(MENSAGENS[r.erro] ?? "Não foi possível excluir. Tente novamente.");
        return;
      }
      setAberto(false);
      router.refresh();
    } catch {
      setErro("Sem conexão com o servidor. Confira a internet e tente de novo.");
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setErro(null);
          setAberto(true);
        }}
        title="Excluir lead"
        aria-label={`Excluir o lead ${leadNome}`}
        className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg border border-base-border bg-base-raised text-ink-faint transition-colors hover:border-loss/50 hover:text-loss"
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 6h18" />
          <path d="M8 6V4h8v2" />
          <path d="M19 6l-1 14H6L5 6" />
          <path d="M10 11v6M14 11v6" />
        </svg>
      </button>

      {aberto && (
        <Modal titulo="Excluir lead" subtitulo={leadNome} onFechar={() => !excluindo && setAberto(false)}>
          <p className="text-sm text-ink">
            <strong>{leadNome}</strong> e todo o histórico dele (anotações e mudanças de etapa) serão apagados
            do sistema. Isso não pode ser desfeito.
          </p>
          <p className="rounded-xl border border-base-border bg-base-raised px-3 py-2 text-xs text-ink-muted">
            Se a pessoa só não quis agora, prefira mover para <strong>Perdido</strong>: assim ela continua na lista
            para um novo contato no futuro.
          </p>
          {erro && (
            <div className="rounded-xl border border-loss/30 bg-loss/10 px-4 py-3 text-sm text-loss">{erro}</div>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setAberto(false)}
              disabled={excluindo}
              className="flex-1 rounded-xl border border-base-border px-4 py-2 text-sm text-ink-muted hover:text-ink"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={excluir}
              disabled={excluindo}
              className="flex-1 rounded-xl bg-loss px-4 py-2 text-sm font-semibold text-white hover:bg-loss/90 disabled:opacity-60"
            >
              {excluindo ? "Excluindo…" : "Excluir lead"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
