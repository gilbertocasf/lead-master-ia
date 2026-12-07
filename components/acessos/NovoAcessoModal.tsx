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

interface CorretorSemAcesso extends Opcao {
  equipeNome: string;
}

export function NovoAcessoModal({
  equipes,
  corretoresSemAcesso,
}: {
  equipes: Opcao[];
  corretoresSemAcesso: CorretorSemAcesso[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("corretor");
  const [equipeId, setEquipeId] = useState("");
  const [corretorId, setCorretorId] = useState("");
  const [senha, setSenha] = useState("");
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [criado, setCriado] = useState<{ email: string; senha: string } | null>(null);

  function abrir() {
    setNome("");
    setEmail("");
    setRole("corretor");
    setEquipeId("");
    setCorretorId("");
    setSenha(gerarSenha());
    setErro(null);
    setCriado(null);
    setOpen(true);
  }

  function fechar() {
    if (loading) return;
    setOpen(false);
    if (criado) router.refresh();
  }

  // Ao escolher um corretor já cadastrado, preenche o nome
  function escolherCorretor(id: string) {
    setCorretorId(id);
    const c = corretoresSemAcesso.find((x) => x.id === id);
    if (c && !nome.trim()) setNome(c.nome);
  }

  const precisaEquipe = role === "gestor" || (role === "corretor" && corretorId === "novo");

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setLoading(true);
    try {
      const res = await fetch("/api/usuarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nome.trim(),
          email: email.trim(),
          role,
          senha,
          equipe_id: precisaEquipe ? equipeId : undefined,
          corretor_id: role === "corretor" ? corretorId : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErro(mensagem(data.erro));
        return;
      }
      setCriado({ email: email.trim().toLowerCase(), senha });
    } catch {
      setErro(mensagem("erro_rede"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        className="inline-flex items-center gap-1.5 rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
        Novo acesso
      </button>

      {open && (
        <Modal titulo={criado ? "Acesso criado" : "Novo acesso"} onFechar={fechar}>
          {criado ? (
            <>
              <div className="rounded-xl border border-win/30 bg-win/10 px-4 py-3 text-sm text-win">
                Pronto! {nome.trim()} já pode entrar no sistema.
              </div>
              <CredenciaisParaEnviar email={criado.email} senha={criado.senha} />
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={fechar}
                  className="rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90"
                >
                  Concluir
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={salvar} className="space-y-4">
              {erro && (
                <div className="rounded-xl border border-loss/30 bg-loss/10 px-4 py-3 text-sm text-loss">{erro}</div>
              )}

              <div>
                <label htmlFor="acesso-role" className={rotuloCls}>
                  Função *
                </label>
                <select
                  id="acesso-role"
                  value={role}
                  onChange={(e) => {
                    setRole(e.target.value);
                    setCorretorId("");
                  }}
                  disabled={loading}
                  className={inputCls}
                >
                  <option value="corretor">Corretor: vê e atende os próprios leads</option>
                  <option value="gestor">Gestor: acompanha a equipe dele</option>
                  <option value="captador">Captador: cadastra leads</option>
                  <option value="admin">Administrador: acesso total</option>
                </select>
              </div>

              {role === "corretor" && (
                <div>
                  <label htmlFor="acesso-corretor" className={rotuloCls}>
                    Corretor *
                  </label>
                  <select
                    id="acesso-corretor"
                    value={corretorId}
                    onChange={(e) => escolherCorretor(e.target.value)}
                    disabled={loading}
                    className={inputCls}
                  >
                    <option value="">Selecione…</option>
                    {corretoresSemAcesso.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome} ({c.equipeNome})
                      </option>
                    ))}
                    <option value="novo">+ Cadastrar como novo corretor</option>
                  </select>
                  <p className="mt-1 text-[11px] text-ink-faint">
                    {corretoresSemAcesso.length > 0
                      ? "Corretores já cadastrados que ainda não têm login."
                      : "Todos os corretores cadastrados já têm login."}
                  </p>
                </div>
              )}

              {precisaEquipe && (
                <div>
                  <label htmlFor="acesso-equipe" className={rotuloCls}>
                    Equipe *
                  </label>
                  <select
                    id="acesso-equipe"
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
                  {role === "corretor" && (
                    <p className="mt-1 text-[11px] text-ink-faint">
                      O corretor novo entra fora do plantão. Coloque-o no plantão na tela Corretores.
                    </p>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="acesso-nome" className={rotuloCls}>
                  Nome *
                </label>
                <input
                  id="acesso-nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  maxLength={120}
                  required
                  disabled={loading}
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="acesso-email" className={rotuloCls}>
                  E-mail de acesso *
                </label>
                <input
                  id="acesso-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="off"
                  required
                  disabled={loading}
                  className={inputCls}
                />
              </div>

              <div>
                <label htmlFor="acesso-senha" className={rotuloCls}>
                  Senha provisória *
                </label>
                <div className="flex gap-2">
                  <input
                    id="acesso-senha"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    autoComplete="off"
                    minLength={6}
                    required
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
                <p className="mt-1 text-[11px] text-ink-faint">
                  No primeiro acesso, o sistema obriga a pessoa a criar a própria senha.
                </p>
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
                  disabled={loading}
                  className="rounded-xl bg-action px-4 py-2 text-sm font-medium text-white hover:bg-action/90 disabled:opacity-60"
                >
                  {loading ? "Criando…" : "Criar acesso"}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
