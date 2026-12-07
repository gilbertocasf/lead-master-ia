"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LeadStatus, STATUS_LABEL, TODOS_STATUS } from "@/lib/types";
import { VendaModal } from "@/components/lead/VendaModal";

const MENSAGENS: Record<string, string> = {
  status_igual: "O lead já está neste status.",
  sem_permissao: "Sem permissão para este lead.",
  nao_autenticado: "Sessão expirada. Entre novamente.",
  lead_nao_encontrado: "Lead não encontrado.",
  so_gestor_conclui: "Só o gestor pode concluir a venda.",
  precisa_estar_fechado: "O lead precisa estar em Fechado antes de concluir a venda.",
  venda_nao_registrada: "Registre o valor da venda antes de concluir.",
  checklist_incompleto: "Marque todas as etapas do checklist da venda antes de concluir.",
  venda_concluida_travada: "Venda concluída: só o gestor pode mudar a etapa.",
  migration_pendente: "A etapa Venda Concluída ainda não foi liberada no banco de dados.",
};

interface Props {
  leadId: string;
  leadNome?: string;
  statusAtual: LeadStatus;
  /** Gestor ou administrador: pode levar o lead para Venda Concluída e tirar de lá */
  podeConcluir?: boolean;
}

export function StatusDropdown({ leadId, leadNome = "Lead", statusAtual, podeConcluir = false }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [valor, setValor] = useState<LeadStatus>(statusAtual);
  const [vendaAberta, setVendaAberta] = useState(false);
  const [confirmarConclusao, setConfirmarConclusao] = useState(false);
  const [enviando, setEnviando] = useState(false);

  // Venda concluída: o corretor só enxerga, não muda mais
  const travado = statusAtual === "venda_concluida" && !podeConcluir;
  // O corretor não vê a opção Venda Concluída (só o gestor conclui)
  const opcoes = TODOS_STATUS.filter(
    (s) => s !== "venda_concluida" || podeConcluir || statusAtual === "venda_concluida"
  );

  async function enviar(status_novo: LeadStatus) {
    setEnviando(true);
    const res = await fetch(`/api/leads/${leadId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status_novo }),
    }).catch(() => null);
    setEnviando(false);

    if (!res || !res.ok) {
      const body = res ? await res.json().catch(() => ({})) : {};
      setErro(MENSAGENS[body.erro] ?? "Não foi possível alterar.");
      setValor(statusAtual);
      return;
    }

    startTransition(() => {
      router.refresh();
    });
  }

  async function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const status_novo = e.target.value as LeadStatus;
    setErro(null);
    setConfirmarConclusao(false);

    // Fechar = registrar a venda. Quem volta de Venda Concluída já tem a venda.
    if (status_novo === "fechado" && statusAtual !== "venda_concluida") {
      setValor("fechado");
      setVendaAberta(true);
      return;
    }

    // Concluir a venda pede confirmação do gestor
    if (status_novo === "venda_concluida") {
      setValor("venda_concluida");
      setConfirmarConclusao(true);
      return;
    }

    setValor(status_novo);
    await enviar(status_novo);
  }

  return (
    <div>
      <select
        value={valor}
        onChange={handleChange}
        disabled={isPending || enviando || travado}
        aria-label="Alterar status"
        title={travado ? "Venda concluída: só o gestor pode mudar a etapa." : undefined}
        className="w-full rounded-lg border border-base-border bg-base-raised px-2 py-1 text-xs text-ink-muted focus:border-action focus:outline-none disabled:opacity-50"
      >
        {opcoes.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </select>
      {erro && <p className="mt-1 text-[10px] text-loss">{erro}</p>}

      {confirmarConclusao && (
        <div className="mt-2 rounded-lg border border-[#14B8A6]/40 bg-[#14B8A6]/10 p-2 text-[11px] text-ink">
          <p>Confere se está tudo certo com esta venda? O valor entra no ranking VGV.</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={enviando}
              onClick={async () => {
                setConfirmarConclusao(false);
                await enviar("venda_concluida");
              }}
              className="rounded-md bg-[#14B8A6] px-2 py-1 font-semibold text-white hover:bg-[#14B8A6]/90 disabled:opacity-50"
            >
              Concluir venda
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmarConclusao(false);
                setValor(statusAtual);
              }}
              className="rounded-md px-2 py-1 text-ink-muted hover:text-ink"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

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
