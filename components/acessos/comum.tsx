"use client";

import { useState, type ReactNode } from "react";

export const PAPEL_ROTULO: Record<string, string> = {
  admin: "Administrador",
  gestor: "Gestor",
  corretor: "Corretor",
  captador: "Captador",
};

export const MENSAGENS: Record<string, string> = {
  nome_obrigatorio: "Informe o nome.",
  email_invalido: "Informe um e-mail válido.",
  papel_invalido: "Escolha o papel.",
  senha_muito_curta: "A senha precisa ter pelo menos 8 caracteres.",
  senha_fraca: "Senha fraca. Use letras e números, com pelo menos 8 caracteres.",
  equipe_obrigatoria: "Escolha a equipe.",
  equipe_invalida: "Equipe inválida ou inativa.",
  corretor_obrigatorio: "Escolha o corretor ou cadastre um novo.",
  corretor_invalido: "Corretor inválido.",
  corretor_ja_tem_acesso: "Esse corretor já tem acesso.",
  email_ja_cadastrado: "Já existe um acesso com esse e-mail.",
  email_corretor_existente: "Já existe um corretor com esse e-mail. Escolha-o na lista de corretores.",
  nao_pode_desativar_a_si_mesmo: "Você não pode desativar o seu próprio acesso.",
  nao_pode_mudar_proprio_papel: "Você não pode mudar o seu próprio papel.",
  papel_corretor_fixo: "Para mudar o papel de um corretor (ou tornar alguém corretor), desative este acesso e crie outro.",
  usuario_nao_encontrado: "Acesso não encontrado.",
  sem_permissao: "Só o administrador pode gerenciar acessos.",
  nao_autenticado: "Sua sessão expirou. Entre novamente.",
  erro_rede: "Erro de conexão. Verifique a internet e tente de novo.",
};

export function mensagem(codigo: string | undefined): string {
  return (codigo && MENSAGENS[codigo]) || "Não foi possível concluir. Tente novamente.";
}

// Senha provisória legível (sem 0/O, 1/l/I)
export function gerarSenha(tamanho = 10): string {
  const letras = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const numeros = "23456789";
  const todos = letras + numeros;
  const r = new Uint32Array(tamanho);
  crypto.getRandomValues(r);
  let s = "";
  for (let i = 0; i < tamanho; i++) s += todos[r[i] % todos.length];
  // garante ao menos um número e uma letra
  return numeros[r[0] % numeros.length] + s.slice(1, -1) + letras[r[1] % letras.length];
}

export const inputCls =
  "w-full rounded-xl border border-base-border bg-base-raised px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-action focus:outline-none disabled:opacity-60";

export const rotuloCls = "mb-1.5 block text-xs font-medium text-ink-muted";

export function Modal({
  titulo,
  subtitulo,
  onFechar,
  children,
}: {
  titulo: string;
  subtitulo?: string;
  onFechar: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="absolute inset-0 bg-black/60" onClick={onFechar} aria-hidden="true" />
      <div className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-base-border bg-base-surface text-left shadow-card">
        <div className="flex items-center justify-between border-b border-base-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-ink">{titulo}</h2>
            {subtitulo && <p className="truncate text-xs text-ink-muted">{subtitulo}</p>}
          </div>
          <button type="button" onClick={onFechar} className="rounded-lg p-1 text-ink-faint hover:text-ink" aria-label="Fechar">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="space-y-4 p-5">{children}</div>
      </div>
    </div>
  );
}

// Caixa com o texto para enviar à pessoa (e-mail + senha provisória)
export function CredenciaisParaEnviar({ email, senha }: { email: string; senha: string }) {
  const [copiado, setCopiado] = useState(false);
  const endereco = typeof window !== "undefined" ? window.location.origin : "";
  const texto =
    `Seu acesso ao Lead Master IA:\n` +
    `Endereço: ${endereco}\n` +
    `E-mail: ${email}\n` +
    `Senha provisória: ${senha}\n` +
    `Ao entrar, troque a senha em "Minha conta".`;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-ink-muted">
        Envie estes dados para a pessoa (por WhatsApp, por exemplo). A senha não aparece de novo depois que
        você fechar esta janela.
      </p>
      <pre className="whitespace-pre-wrap break-all rounded-xl border border-base-border bg-base-raised px-3 py-2 text-xs text-ink">
        {texto}
      </pre>
      <button
        type="button"
        onClick={copiar}
        className="rounded-xl border border-base-border px-3 py-1.5 text-xs font-medium text-ink-muted hover:border-action hover:text-action"
      >
        {copiado ? "Copiado!" : "Copiar mensagem"}
      </button>
    </div>
  );
}
