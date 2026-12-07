"use client";

import { useActionState, useState } from "react";
import { criarSenhaPropria, type EstadoPrimeiroAcesso } from "./actions";

const INICIAL: EstadoPrimeiroAcesso = { mensagem: null };

export function PrimeiroAcessoForm() {
  const [estado, acao, pendente] = useActionState(criarSenhaPropria, INICIAL);
  const [mostrar, setMostrar] = useState(false);

  const campo =
    "w-full rounded-xl border border-base-border bg-base-surface px-4 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-action focus:outline-none focus:ring-1 focus:ring-action disabled:opacity-60";
  const rotulo = "mb-1 block text-sm font-medium text-ink-muted";

  return (
    <form action={acao} className="space-y-4">
      {estado.mensagem && (
        <div className="rounded-xl border border-loss/30 bg-loss/10 px-4 py-3 text-sm text-loss">
          {estado.mensagem}
        </div>
      )}
      <div>
        <label htmlFor="senha_nova" className={rotulo}>
          Nova senha (mínimo 8 caracteres)
        </label>
        <input
          id="senha_nova"
          name="senha_nova"
          type={mostrar ? "text" : "password"}
          autoComplete="new-password"
          minLength={8}
          required
          autoFocus
          disabled={pendente}
          className={campo}
        />
      </div>
      <div>
        <label htmlFor="senha_confirmar" className={rotulo}>
          Repita a nova senha
        </label>
        <input
          id="senha_confirmar"
          name="senha_confirmar"
          type={mostrar ? "text" : "password"}
          autoComplete="new-password"
          minLength={8}
          required
          disabled={pendente}
          className={campo}
        />
      </div>
      <label className="flex items-center gap-2 text-xs text-ink-muted">
        <input
          type="checkbox"
          checked={mostrar}
          onChange={(e) => setMostrar(e.target.checked)}
          className="h-4 w-4 rounded border-base-border accent-action"
        />
        Mostrar senha
      </label>
      <button
        type="submit"
        disabled={pendente}
        className="w-full rounded-xl bg-action px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-action/90 disabled:opacity-60"
      >
        {pendente ? "Salvando…" : "Salvar e entrar"}
      </button>
    </form>
  );
}
