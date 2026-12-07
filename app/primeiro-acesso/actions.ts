"use server";

import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase-server";
import { createSupabaseAdmin } from "@/lib/supabase-admin";

export interface EstadoPrimeiroAcesso {
  mensagem: string | null;
}

// Troca obrigatória da senha provisória criada pelo administrador.
// Depois de gravar a nova senha, retira a marca "trocar_senha" (só a chave de serviço consegue)
// e libera a entrada no sistema.
export async function criarSenhaPropria(
  _anterior: EstadoPrimeiroAcesso,
  formData: FormData
): Promise<EstadoPrimeiroAcesso> {
  const nova = String(formData.get("senha_nova") ?? "");
  const confirmar = String(formData.get("senha_confirmar") ?? "");

  if (!nova || !confirmar) {
    return { mensagem: "Preencha os dois campos." };
  }
  if (nova.length < 8) {
    return { mensagem: "A nova senha precisa ter pelo menos 8 caracteres." };
  }
  if (nova !== confirmar) {
    return { mensagem: "A confirmação não é igual à nova senha." };
  }

  const sb = createSupabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) {
    redirect("/login");
  }

  const { error } = await sb.auth.updateUser({ password: nova });
  if (error) {
    const msg = error.message.toLowerCase();
    const igual = error.code === "same_password" || msg.includes("different from the old");
    return {
      mensagem: igual
        ? "A nova senha precisa ser diferente da senha provisória."
        : msg.includes("password")
          ? "Senha fraca. Use letras e números, com pelo menos 8 caracteres."
          : "Não foi possível salvar a senha. Tente novamente.",
    };
  }

  const admin = createSupabaseAdmin();
  const { error: errMarca } = await admin.auth.admin.updateUserById(user.id, {
    app_metadata: { trocar_senha: false },
  });
  if (errMarca) {
    return {
      mensagem:
        "A senha foi salva, mas não conseguimos liberar o acesso. Saia e entre de novo com a nova senha.",
    };
  }

  // A sessão em uso ainda carrega a marca antiga; renovar faz o sistema ler a marca já retirada.
  await sb.auth.refreshSession().catch(() => undefined);

  redirect("/");
}
