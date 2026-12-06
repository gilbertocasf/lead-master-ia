"use server";

import { createClient } from "@supabase/supabase-js";
import { createSupabaseServer } from "@/lib/supabase-server";

export interface EstadoTrocaSenha {
  ok: boolean;
  mensagem: string | null;
}

export async function trocarSenha(
  _anterior: EstadoTrocaSenha,
  formData: FormData
): Promise<EstadoTrocaSenha> {
  const atual = String(formData.get("senha_atual") ?? "");
  const nova = String(formData.get("senha_nova") ?? "");
  const confirmar = String(formData.get("senha_confirmar") ?? "");

  if (!atual || !nova || !confirmar) {
    return { ok: false, mensagem: "Preencha os três campos." };
  }
  if (nova.length < 8) {
    return { ok: false, mensagem: "A nova senha precisa ter pelo menos 8 caracteres." };
  }
  if (nova !== confirmar) {
    return { ok: false, mensagem: "A confirmação não é igual à nova senha." };
  }
  if (nova === atual) {
    return { ok: false, mensagem: "A nova senha precisa ser diferente da atual." };
  }

  const sb = createSupabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user?.email) {
    return { ok: false, mensagem: "Sua sessão expirou. Entre novamente." };
  }

  // Confere a senha atual com um cliente separado, sem mexer na sessão aberta
  const verificador = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { error: errAtual } = await verificador.auth.signInWithPassword({
    email: user.email,
    password: atual,
  });
  if (errAtual) {
    return { ok: false, mensagem: "A senha atual está incorreta." };
  }
  // "local" encerra só essa conferência, não a sessão em uso
  await verificador.auth.signOut({ scope: "local" }).catch(() => undefined);

  const { error } = await sb.auth.updateUser({ password: nova });
  if (error) {
    const msg = error.message.toLowerCase();
    return {
      ok: false,
      mensagem: msg.includes("password")
        ? "Senha fraca. Use letras e números, com pelo menos 8 caracteres."
        : "Não foi possível trocar a senha. Tente novamente.",
    };
  }

  return { ok: true, mensagem: "Senha trocada. Use a nova senha no próximo acesso." };
}
