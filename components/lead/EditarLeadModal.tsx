"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export interface DadosEditaveis {
  nome: string;
  telefone: string;
  interesse: string;
  faixa_valor: string;
  observacoes: string;
}

const MENSAGENS: Record<string, string> = {
  nome_obrigatorio: "Preencha o nome.",
  telefone_obrigatorio: "Preencha o telefone.",
  telefone_invalido: "Telefone inválido. Use DDD e número, por exemplo (62) 99999-0000.",
  telefone_em_uso: "Esse telefone já está em outro lead.",
  nome_muito_longo: "O nome está longo demais.",
  telefone_muito_longo: "O telefone está longo demais.",
  interesse_muito_longo: "O interesse está longo demais (até 300 letras).",
  faixa_valor_muito_longo: "A faixa de valor está longa demais (até 120 letras).",
  observacoes_muito_longo: "As observações estão longas demais (até 2.000 letras).",
  sem_permissao: "Você não pode editar este lead.",
  lead_nao_encontrado: "Este lead não existe mais.",
  nao_autenticado: "Sua sessão expirou. Entre novamente.",
  erro_rede: "Sem conexão com o servidor. Confira a internet e tente de novo.",
};

const mensagem = (codigo: unknown) =>
  (typeof codigo === "string" && MENSAGENS[codigo]) || "Não foi possível salvar. Tente novamente.";

/**
 * Botão "Editar" dos dados do lead (nome, telefone, interesse, faixa de valor
 * e observações). Quem vê o botão: admin, gestor e o corretor do lead; o
 * servidor confere de novo. Cada edição entra na linha do tempo.
 */
export function EditarLeadModal({
  leadId,
  dados,
  perdido = false,
}: {
  leadId: string;
  dados: DadosEditaveis;
  perdido?: boolean;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [form, setForm] = useState<DadosEditaveis>(dados);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function abrir() {
    setForm(dados);
    setErro(null);
    setAberto(true);
  }

  function fechar() {
    if (!salvando) setAberto(false);
  }

  const campo =
    (chave: keyof DadosEditaveis) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [chave]: e.target.value }));

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);

    // Envia só o que mudou
    const mudou: Partial<DadosEditaveis> = {};
    for (const chave of Object.keys(form) as (keyof DadosEditaveis)[]) {
      if (form[chave].trim() !== dados[chave].trim()) mudou[chave] = form[chave];
    }
    if (Object.keys(mudou).length === 0) {
      setAberto(false);
      return;
    }

    setSalvando(true);
    try {
      const res = await fetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mudou),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(mensagem(r.erro));
        return;
      }
      setAberto(false);
      router.refresh();
    } catch {
      setErro(mensagem("erro_rede"));
    } finally {
      setSalvando(false);
    }
  }

  const inputCls =
    "w-full rounded-xl border border-base-border bg-base-raised px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-action focus:outline-none disabled:opacity-60";
  const rotuloCls = "mb-1.5 block text-xs font-medium text-ink-muted";

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        className="inline-flex items-center gap-1.5 rounded-lg border border-base-border px-3 py-1.5 text-xs font-medium text-ink-muted hover:text-ink"
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
        Editar
      </button>

      {aberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Editar lead">
          <div className="absolute inset-0 bg-black/60" onClick={fechar} aria-hidden="true" />
          <div className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-base-border bg-base-surface text-left shadow-card">
            <div className="flex items-center justify-between border-b border-base-border px-5 py-4">
              <h2 className="font-display text-base font-semibold text-ink">Editar lead</h2>
              <button type="button" onClick={fechar} className="rounded-lg p-1 text-ink-faint hover:text-ink" aria-label="Fechar">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <form onSubmit={salvar} className="space-y-4 p-5">
              {erro && (
                <div className="rounded-xl border border-loss/30 bg-loss/10 px-4 py-3 text-sm text-loss">{erro}</div>
              )}

              <div>
                <label className={rotuloCls}>Nome *</label>
                <input type="text" required maxLength={200} value={form.nome} onChange={campo("nome")} disabled={salvando} className={inputCls} />
              </div>

              <div>
                <label className={rotuloCls}>Telefone *</label>
                <input type="tel" required maxLength={40} value={form.telefone} onChange={campo("telefone")} disabled={salvando} className={inputCls} placeholder="(00) 00000-0000" />
              </div>

              <div>
                <label className={rotuloCls}>Interesse</label>
                <input type="text" maxLength={300} value={form.interesse} onChange={campo("interesse")} disabled={salvando} className={inputCls} placeholder="Ex.: Compra • Casa 3 quartos" />
              </div>

              <div>
                <label className={rotuloCls}>Faixa de valor</label>
                <input type="text" maxLength={120} value={form.faixa_valor} onChange={campo("faixa_valor")} disabled={salvando} className={inputCls} placeholder="Ex.: até R$ 200 mil" />
              </div>

              <div>
                <label className={rotuloCls}>Observações</label>
                <textarea rows={4} maxLength={2000} value={form.observacoes} onChange={campo("observacoes")} disabled={salvando} className={`${inputCls} resize-y`} placeholder="O que o cliente procura, preferências, melhor horário…" />
                {perdido && (
                  <p className="mt-1 text-xs text-ink-faint">
                    Este lead está em Perdidos: as observações aparecem como o motivo da perda.
                  </p>
                )}
              </div>

              <p className="text-xs text-ink-faint">A alteração fica registrada na linha do tempo do lead.</p>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={fechar}
                  disabled={salvando}
                  className="rounded-xl border border-base-border px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  className="rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90 disabled:opacity-60"
                >
                  {salvando ? "Salvando…" : "Salvar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
