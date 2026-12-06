// Verifica se quem chama é administrador da imobiliária.
// Usado pelas rotas de gestão de acessos (/api/usuarios).

import { NextResponse } from "next/server";
import { createSupabaseServer } from "./supabase-server";
import { createSupabaseAdmin } from "./supabase-admin";
import { isMockMode } from "./supabase";

export interface ContextoAdmin {
  operador: { id: string; imobiliaria_id: string; auth_user_id: string; nome: string };
  admin: ReturnType<typeof createSupabaseAdmin>;
}

export const PAPEIS = ["admin", "gestor", "corretor", "captador"] as const;
export type Papel = (typeof PAPEIS)[number];

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function exigirAdmin(): Promise<ContextoAdmin | NextResponse> {
  if (isMockMode) {
    return NextResponse.json({ erro: "supabase_nao_configurado" }, { status: 503 });
  }

  const sb = createSupabaseServer();
  const {
    data: { user },
    error,
  } = await sb.auth.getUser();
  if (error || !user) {
    return NextResponse.json({ erro: "nao_autenticado" }, { status: 401 });
  }

  const { data: u } = await sb
    .from("usuarios")
    .select("id, imobiliaria_id, role, nome")
    .eq("auth_user_id", user.id)
    .eq("ativo", true)
    .single();

  if (!u?.imobiliaria_id || u.role !== "admin") {
    return NextResponse.json({ erro: "sem_permissao" }, { status: 403 });
  }

  let admin: ReturnType<typeof createSupabaseAdmin>;
  try {
    admin = createSupabaseAdmin();
  } catch {
    return NextResponse.json({ erro: "servico_indisponivel" }, { status: 503 });
  }

  return {
    operador: {
      id: String(u.id),
      imobiliaria_id: String(u.imobiliaria_id),
      auth_user_id: user.id,
      nome: String(u.nome ?? ""),
    },
    admin,
  };
}
