"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export interface VendaAtual {
  valor: number;
  imovel: string | null;
  dataVenda: string; // AAAA-MM-DD
}

const MENSAGENS: Record<string, string> = {
  valor_invalido: "Informe o valor da venda (maior que zero).",
  data_futura: "A data da venda não pode ser no futuro.",
  lead_sem_corretor: "Atribua o lead a um corretor antes de registrar a venda.",
  lead_perdido: "Este lead está como perdido. Mude o status antes de registrar a venda.",
  venda_concluida_travada: "Esta venda já foi concluída pelo gestor. Só o gestor pode alterar o valor.",
  migration_pendente: "Recurso ainda não liberado no banco de dados.",
  sem_permissao: "Você não tem permissão para registrar a venda deste lead.",
  nao_autenticado: "Sua sessão expirou. Entre novamente.",
  lead_nao_encontrado: "Lead não encontrado.",
  erro_rede: "Erro de conexão. Verifique a internet e tente de novo.",
};

// "450.000" → 450000 · "1.250.000,50" → 1250000.5 · "R$ 380 000" → 380000
export function lerValorBRL(texto: string): number {
  let s = texto.replace(/[R$\s]/g, "");
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else {
    s = s.replace(/\./g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function hojeSP(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
}

function formatarValor(n: number): string {
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

interface Props {
  leadId: string;
  leadNome: string;
  vendaAtual?: VendaAtual | null;
  // Modo controlado (usado pelo pipeline ao escolher "Fechado")
  aberto?: boolean;
  onFechar?: () => void;
  // Texto do botão no modo não controlado
  rotuloBotao?: string;
}

export function VendaModal({
  leadId,
  leadNome,
  vendaAtual = null,
  aberto,
  onFechar,
  rotuloBotao,
}: Props) {
  const router = useRouter();
  const controlado = aberto !== undefined;
  const [abertoInterno, setAbertoInterno] = useState(false);
  const open = controlado ? aberto : abertoInterno;

  const [valor, setValor] = useState(vendaAtual ? formatarValor(vendaAtual.valor) : "");
  const [imovel, setImovel] = useState(vendaAtual?.imovel ?? "");
  const [data, setData] = useState(vendaAtual?.dataVenda ?? hojeSP());
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState(false);

  function fechar() {
    if (loading) return;
    setErro(null);
    setSucesso(false);
    if (controlado) onFechar?.();
    else setAbertoInterno(false);
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const n = lerValorBRL(valor);
    if (!Number.isFinite(n) || n <= 0) {
      setErro(MENSAGENS.valor_invalido);
      return;
    }
    setErro(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/leads/${leadId}/venda`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ valor: n, imovel: imovel.trim(), data_venda: data }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(MENSAGENS[body.erro] ?? "Não foi possível registrar. Tente novamente.");
        return;
      }
      setSucesso(true);
      router.refresh();
      setTimeout(() => {
        setSucesso(false);
        if (controlado) onFechar?.();
        else setAbertoInterno(false);
      }, 1200);
    } catch {
      setErro(MENSAGENS.erro_rede);
    } finally {
      setLoading(false);
    }
  }

  const inputCls =
    "w-full rounded-xl border border-base-border bg-base-raised px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-action focus:outline-none disabled:opacity-60";

  return (
    <>
      {!controlado && (
        <button
          type="button"
          onClick={() => setAbertoInterno(true)}
          className={
            vendaAtual
              ? "rounded-lg border border-base-border px-3 py-1.5 text-xs font-medium text-ink-muted hover:border-action hover:text-action"
              : "inline-flex items-center gap-1.5 rounded-xl bg-win px-4 py-2 text-sm font-semibold text-white hover:bg-win/90"
          }
        >
          {rotuloBotao ?? (vendaAtual ? "Corrigir venda" : "Registrar venda")}
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Registrar venda"
        >
          <div className="absolute inset-0 bg-black/60" onClick={fechar} aria-hidden="true" />

          <form
            onSubmit={salvar}
            className="relative w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-base-border bg-base-surface text-left shadow-card"
          >
            <div className="flex items-center justify-between border-b border-base-border px-5 py-4">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-ink">
                  {vendaAtual ? "Corrigir venda" : "Registrar venda"}
                </h2>
                <p className="truncate text-xs text-ink-muted">{leadNome}</p>
              </div>
              <button
                type="button"
                onClick={fechar}
                disabled={loading}
                className="rounded-lg p-1 text-ink-faint hover:text-ink disabled:opacity-50"
                aria-label="Fechar"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="space-y-4 p-5">
              <p className="text-xs text-ink-muted">
                O lead passa para <span className="font-medium text-win">Fechado</span> e o valor entra
                no ranking do corretor e no VGV do painel.
              </p>

              {erro && (
                <div className="rounded-xl border border-loss/30 bg-loss/10 px-4 py-3 text-sm text-loss">
                  {erro}
                </div>
              )}
              {sucesso && (
                <div className="rounded-xl border border-win/30 bg-win/10 px-4 py-3 text-sm text-win">
                  Venda registrada.
                </div>
              )}

              <div>
                <label htmlFor={`venda-valor-${leadId}`} className="mb-1.5 block text-xs font-medium text-ink-muted">
                  Valor da venda (R$) *
                </label>
                <input
                  id={`venda-valor-${leadId}`}
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                  placeholder="Ex.: 450.000"
                  disabled={loading || sucesso}
                  className={`${inputCls} tnum`}
                />
              </div>

              <div>
                <label htmlFor={`venda-imovel-${leadId}`} className="mb-1.5 block text-xs font-medium text-ink-muted">
                  Imóvel
                </label>
                <input
                  id={`venda-imovel-${leadId}`}
                  value={imovel}
                  maxLength={300}
                  onChange={(e) => setImovel(e.target.value)}
                  placeholder="Ex.: Apto 2 quartos, Setor Bueno"
                  disabled={loading || sucesso}
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor={`venda-data-${leadId}`} className="mb-1.5 block text-xs font-medium text-ink-muted">
                  Data da venda
                </label>
                <input
                  id={`venda-data-${leadId}`}
                  type="date"
                  value={data}
                  max={hojeSP()}
                  onChange={(e) => setData(e.target.value)}
                  disabled={loading || sucesso}
                  className={inputCls}
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={fechar}
                  disabled={loading}
                  className="rounded-xl border border-base-border px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading || sucesso}
                  className="rounded-xl bg-win px-4 py-2 text-sm font-semibold text-white hover:bg-win/90 disabled:opacity-60"
                >
                  {loading ? "Salvando…" : sucesso ? "Salvo!" : "Salvar venda"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
