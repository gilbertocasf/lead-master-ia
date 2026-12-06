"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LeadStatus, STATUS_LABEL, PIPELINE_ORDER } from "@/lib/types";
import { VendaModal } from "@/components/lead/VendaModal";

const ALL_STATUS: LeadStatus[] = [...PIPELINE_ORDER, "perdido"];

const MENSAGENS: Record<string, string> = {
  status_igual: "O lead já está neste status.",
  sem_permissao: "Sem permissão para este lead.",
  nao_autenticado: "Sessão expirada. Entre novamente.",
  lead_nao_encontrado: "Lead não encontrado.",
};

interface Props {
  leadId: string;
  leadNome?: string;
  statusAtual: LeadStatus;
}

export function StatusDropdown({ leadId, leadNome = "Lead", statusAtual }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [valor, setValor] = useState<LeadStatus>(statusAtual);
  const [vendaAberta, setVendaAberta] = useState(false);

  async function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const status_novo = e.target.value as LeadStatus;
    setErro(null);

    // Fechar = registrar a venda (valor entra no ranking e no VGV)
    if (status_novo === "fechado") {
      setValor("fechado");
      setVendaAberta(true);
      return;
    }

    setValor(status_novo);
    const res = await fetch(`/api/leads/${leadId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status_novo }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setErro(MENSAGENS[body.erro] ?? "Não foi possível alterar.");
      setValor(statusAtual);
      return;
    }

    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div>
      <select
        value={valor}
        onChange={handleChange}
        disabled={isPending}
        aria-label="Alterar status"
        className="w-full rounded-lg border border-base-border bg-base-raised px-2 py-1 text-xs text-ink-muted focus:border-action focus:outline-none disabled:opacity-50"
      >
        {ALL_STATUS.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </select>
      {erro && <p className="mt-1 text-[10px] text-loss">{erro}</p>}

      <VendaModal
        leadId={leadId}
        leadNome={leadNome}
        aberto={vendaAberta}
        onFechar={() => {
          setVendaAberta(false);
          // Se a venda não foi salva, volta o seletor para o status atual
          setValor(statusAtual);
        }}
      />
    </div>
  );
}
