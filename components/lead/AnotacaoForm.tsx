"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const LIMITE = 2000;

const MENSAGENS: Record<string, string> = {
  texto_obrigatorio: "Escreva a anotação antes de salvar.",
  texto_muito_longo: `A anotação pode ter até ${LIMITE} caracteres.`,
  migration_pendente: "Recurso ainda não liberado no banco de dados.",
  sem_permissao: "Você não tem permissão para anotar neste lead.",
  nao_autenticado: "Sua sessão expirou. Entre novamente.",
  lead_nao_encontrado: "Lead não encontrado.",
  erro_rede: "Erro de conexão. Verifique a internet e tente de novo.",
};

export function AnotacaoForm({ leadId }: { leadId: string }) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const limpo = texto.trim();
    if (!limpo) {
      setErro(MENSAGENS.texto_obrigatorio);
      return;
    }
    setErro(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/leads/${leadId}/anotacoes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: limpo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(MENSAGENS[data.erro] ?? "Não foi possível salvar. Tente novamente.");
        return;
      }
      setTexto("");
      setSalvo(true);
      setTimeout(() => setSalvo(false), 2500);
      router.refresh();
    } catch {
      setErro(MENSAGENS.erro_rede);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-2 border-b border-base-border p-5">
      <label htmlFor={`anotacao-${leadId}`} className="block text-xs font-medium text-ink-muted">
        Nova anotação
      </label>
      <textarea
        id={`anotacao-${leadId}`}
        value={texto}
        onChange={(e) => setTexto(e.target.value.slice(0, LIMITE))}
        rows={3}
        placeholder="Ex.: Liguei às 14h, quer visitar o apartamento no sábado de manhã."
        disabled={loading}
        className="w-full resize-y rounded-xl border border-base-border bg-base-raised px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-action focus:outline-none disabled:opacity-60"
      />
      {erro && <p className="text-xs text-loss">{erro}</p>}
      <div className="flex items-center justify-between gap-3">
        <span className="tnum text-[11px] text-ink-faint">
          {texto.length}/{LIMITE}
        </span>
        <div className="flex items-center gap-3">
          {salvo && <span className="text-xs text-win">Anotação salva.</span>}
          <button
            type="submit"
            disabled={loading || !texto.trim()}
            className="rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90 disabled:opacity-50"
          >
            {loading ? "Salvando…" : "Salvar anotação"}
          </button>
        </div>
      </div>
    </form>
  );
}
