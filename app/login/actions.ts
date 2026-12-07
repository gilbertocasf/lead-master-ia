"use server";

import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase-server";
import { createSupabaseAdmin } from "@/lib/supabase-admin";

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    redirect("/login?error=" + encodeURIComponent("Preencha e-mail e senha."));
  }

  const sb = createSupabaseServer();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });

  if (error) {
    const banido =
      error.code === "user_banned" || error.message.toLowerCase().includes("banned");
    const msg = banido
      ? "Este acesso foi desativado. Fale com o administrador da imobiliária."
      : error.message === "Invalid login credentials"
        ? "E-mail ou senha incorretos."
        : "Erro ao autenticar. Tente novamente.";
    redirect("/login?error=" + encodeURIComponent(msg));
  }

  // Quem foi desconectado para trocar a senha ("sair") entrou de novo com a senha
  // atual: agora a marca vira true e o sistema leva para /primeiro-acesso.
  if (data.user?.app_metadata?.trocar_senha === "sair") {
    let falhou = false;
    try {
      const { error: erroMarca } = await createSupabaseAdmin().auth.admin.updateUserById(data.user.id, {
        app_metadata: { trocar_senha: true },
      });
      falhou = Boolean(erroMarca);
    } catch {
      falhou = true;
    }
    if (falhou) {
      await sb.auth.signOut();
      redirect("/login?error=" + encodeURIComponent("Não foi possível entrar agora. Tente de novo em instantes."));
    }
  }

  redirect("/");
}

export async function logout() {
  const sb = createSupabaseServer();
  await sb.auth.signOut();
  redirect("/login");
}
