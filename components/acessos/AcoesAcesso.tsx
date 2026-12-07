"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CredenciaisParaEnviar,
  Modal,
  gerarSenha,
  inputCls,
  mensagem,
  rotuloCls,
} from "./comum";

interface Opcao {
  id: string;
  nome: string;
}

export interface AcessoLinha {
  id: string;
  nome: string;
  email: string;
  role: string;
  equipeId: string | null;
  ativo: boolean;
}

type Aberto = null | "editar" | "senha" | "desativar";

export function AcoesAcesso({
  acesso,
  ehVoceMesmo,
  equipes,
}: {
  acesso: AcessoLinha;
  ehVoceMesmo: boolean;
  equipes: Opcao[];
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState<Aberto>(null);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // editar
  const [nome, setNome] = useState(acesso.nome);
  const [role, setRole] = useState(acesso.role);
  const [equipeId, setEquipeId] = useState(acesso.equipeId ?? "");
  // senha
  const [senha, setSenha] = useState("");
  const [senhaDefinida, setSenhaDefinida] = useState(false);

  function abrir(qual: Aberto) {
    setErro(null);
    setLoading(false);
    if (qual === "editar") {
      setNome(acesso.nome);
      setRole(acesso.role);
      setEquipeId(acesso.equipeId ?? "");
    }
    if (qual === "senha") {
      setSenha(gerarSenha());
      setSenhaDefinida(false);
    }
    setAberto(qual);
  }

  function fechar() {
    if (loading) return;
    setAberto(null);
  }

  async function enviar(corpo: Record<string, unknown>): Promise<boolean> {
    setErro(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/usuarios/${acesso.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(mensagem(data.erro));
        return false;
      }
      return true;
    } catch {
      setErro(mensagem("erro_rede"));
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function salvarEdicao(e: React.FormEvent) {
    e.preventDefault();
    const ok = await enviar({
      acao: "editar",
      nome: nome.trim(),
      role,
      equipe_id: role === "gestor" ? equipeId : undefined,
    });
    if (ok) {
      setAberto(null);
      router.refresh();
    }
  }

  async function salvarSenha(e: React.FormEvent) {
    e.preventDefault();
    const ok = await enviar({ acao: "redefinir_senha", senha });
    if (ok) setSenhaDefinida(true);
  }

  async function alternarAtivo() {
    const ok = await enviar({ acao: acesso.ativo ? "desativar" : "reativar" });
    if (ok) {
      setAberto(null);
      router.refresh();
    }
  }

  const botao =
    "rounded-lg border border-base-border px-2.5 py-1 text-xs font-medium text-ink-muted hover:border-action hover:text-action disabled:opacity-50";
  const papelFixo = acesso.role === "corretor";

  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      <button type="button" onClick={() => abrir("editar")} className={botao}>
        Editar
      </button>
      <button type="button" onClick={() => abrir("senha")} className={botao} disabled={!acesso.ativo}>
        Nova senha
      </button>
      {!ehVoceMesmo &&
        (acesso.ativo ? (
          <button
            type="button"
            onClick={() => abrir("desativar")}
            className="rounded-lg border border-base-border px-2.5 py-1 text-xs font-medium text-ink-muted hover:border-loss hover:text-loss"
          >
            Desativar
          </button>
        ) : (
          <button type="button" onClick={alternarAtivo} disabled={loading} className={botao}>
            {loading ? "Reativando…" : "Reativar"}
          </button>
        ))}

      {aberto === "editar" && (
        <Modal titulo="Editar acesso" subtitulo={acesso.email} onFechar={fechar}>
          <form onSubmit={salvarEdicao} className="space-y-4">
            {erro && <div className="rounded-xl border border-loss/30 bg-loss/10 px-4 py-3 text-sm text-loss">{erro}</div>}
            <div>
              <label htmlFor={`ed-nome-${acesso.id}`} className={rotuloCls}>
                Nome
              </label>
              <input
                id={`ed-nome-${acesso.id}`}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                maxLength={120}
                required
                disabled={loading}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor={`ed-role-${acesso.id}`} className={rotuloCls}>
                Função
              </label>
              <select
                id={`ed-role-${acesso.id}`}
                value={role}
                onChange={(e) => setRole(e.target.value)}
                disabled={loading || papelFixo || ehVoceMesmo}
                className={inputCls}
              >
                {papelFixo ? (
                  <option value="corretor">Corretor</option>
                ) : (
                  <>
                    <option value="admin">Administrador</option>
                    <option value="gestor">Gestor</option>
                    <option value="captador">Captador</option>
                  </>
                )}
              </select>
              {papelFixo && (
                <p className="mt-1 text-[11px] text-ink-faint">
                  A função de corretor não muda por aqui: desative este acesso e crie outro.
                </p>
              )}
            </div>
            {role === "gestor" && (
              <div>
                <label htmlFor={`ed-equipe-${acesso.id}`} className={rotuloCls}>
                  Equipe do gestor
                </label>
                <select
                  id={`ed-equipe-${acesso.id}`}
                  value={equipeId}
                  onChange={(e) => setEquipeId(e.target.value)}
                  disabled={loading}
                  className={inputCls}
                >
                  <option value="">Selecione…</option>
                  {equipes.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={fechar} disabled={loading} className="rounded-xl border border-base-border px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink">
                Cancelar
              </button>
              <button type="submit" disabled={loading} className="rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90 disabled:opacity-60">
                {loading ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {aberto === "senha" && (
        <Modal titulo="Nova senha provisória" subtitulo={acesso.nome} onFechar={fechar}>
          {senhaDefinida ? (
            <>
              <div className="rounded-xl border border-win/30 bg-win/10 px-4 py-3 text-sm text-win">
                Senha trocada. A senha antiga não funciona mais.
              </div>
              <CredenciaisParaEnviar email={acesso.email} senha={senha} />
              <div className="flex justify-end pt-1">
                <button type="button" onClick={fechar} className="rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90">
                  Concluir
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={salvarSenha} className="space-y-4">
              {erro && <div className="rounded-xl border border-loss/30 bg-loss/10 px-4 py-3 text-sm text-loss">{erro}</div>}
              <p className="text-xs text-ink-muted">
                Use quando a pessoa esquecer a senha. Ela entra com a senha provisória e o sistema obriga a criar uma nova no mesmo acesso.
              </p>
              <div>
                <label htmlFor={`senha-${acesso.id}`} className={rotuloCls}>
                  Senha provisória
                </label>
                <div className="flex gap-2">
                  <input
                    id={`senha-${acesso.id}`}
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    minLength={6}
                    required
                    autoComplete="off"
                    disabled={loading}
                    className={`${inputCls} font-mono`}
                  />
                  <button
                    type="button"
                    onClick={() => setSenha(gerarSenha())}
                    disabled={loading}
                    className="shrink-0 rounded-xl border border-base-border px-3 text-xs font-medium text-ink-muted hover:border-action hover:text-action"
                  >
                    Gerar outra
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={fechar} disabled={loading} className="rounded-xl border border-base-border px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink">
                  Cancelar
                </button>
                <button type="submit" disabled={loading} className="rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90 disabled:opacity-60">
                  {loading ? "Salvando…" : "Definir senha"}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      {aberto === "desativar" && (
        <Modal titulo="Desativar acesso" subtitulo={acesso.nome} onFechar={fechar}>
          {erro && <div className="rounded-xl border border-loss/30 bg-loss/10 px-4 py-3 text-sm text-loss">{erro}</div>}
          <p className="text-sm text-ink-muted">
            {acesso.nome} não vai mais conseguir entrar no sistema.
            {acesso.role === "corretor" && " Ele também sai do plantão e para de receber leads."} Os leads e o
            histórico continuam guardados, e você pode reativar depois.
          </p>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={fechar} disabled={loading} className="rounded-xl border border-base-border px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink">
              Cancelar
            </button>
            <button
              type="button"
              onClick={alternarAtivo}
              disabled={loading}
              className="rounded-xl bg-loss px-4 py-2 text-sm font-medium text-white hover:bg-loss/90 disabled:opacity-60"
            >
              {loading ? "Desativando…" : "Desativar acesso"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
