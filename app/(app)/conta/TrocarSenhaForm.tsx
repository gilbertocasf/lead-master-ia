"use client";

import { useActionState, useEffect, useRef } from "react";
import { trocarSenha, type EstadoTrocaSenha } from "./actions";

const INICIAL: EstadoTrocaSenha = { ok: false, mensagem: null };

export function TrocarSenhaForm() {
  const [estado, acao, pendente] = useActionState(trocarSenha, INICIAL);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado.ok) formRef.current?.reset();
  }, [estado]);

  const campo =
    "w-full rounded-xl border border-base-border bg-base-raised px-3 py-2 text-sm text-ink focus:border-action focus:outline-none disabled:opacity-60";
  const rotulo = "mb-1.5 block text-xs font-medium text-ink-muted";

  return (
    <form ref={formRef} action={acao} className="space-y-4 p-5">
      {estado.mensagem && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            estado.ok ? "border-win/30 bg-win/10 text-win" : "border-loss/30 bg-loss/10 text-loss"
          }`}
        >
          {estado.mensagem}
        </div>
      )}
      <div>
        <label htmlFor="senha_atual" className={rotulo}>
          Senha atual
        </label>
        <input id="senha_atual" name="senha_atual" type="password" autoComplete="current-password" required disabled={pendente} className={campo} />
      </div>
      <div>
        <label htmlFor="senha_nova" className={rotulo}>
          Nova senha (mínimo 8 caracteres)
        </label>
        <input id="senha_nova" name="senha_nova" type="password" autoComplete="new-password" minLength={8} required disabled={pendente} className={campo} />
      </div>
      <div>
        <label htmlFor="senha_confirmar" className={rotulo}>
          Repita a nova senha
        </label>
        <input id="senha_confirmar" name="senha_confirmar" type="password" autoComplete="new-password" minLength={8} required disabled={pendente} className={campo} />
      </div>
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pendente}
          className="rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90 disabled:opacity-60"
        >
          {pendente ? "Trocando…" : "Trocar senha"}
        </button>
      </div>
    </form>
  );
}
