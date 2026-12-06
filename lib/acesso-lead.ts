// Verificação de acesso a um lead — usada pelas rotas de anotação e venda.
//
// Regras (mesmas da rota de status):
//   admin    → qualquer lead da própria imobiliária
//   gestor   → leads da própria equipe
//   corretor → leads atribuídos a ele
//   captador → sem acesso a estas operações
//
// Devolve o contexto pronto ou um NextResponse com o erro.

import { NextResponse } from "next/server";
import { createSupabaseServer } from "./supabase-server";
import { createSupabaseAdmin } from "./supabase-admin";
import { isMockMode } from "./supabase";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface UsuarioOperador {
  id: string;
  imobiliaria_id: string;
  role: "admin" | "gestor" | "corretor" | "captador";
  equipe_id: string | null;
  nome: string;
}

export interface LeadAcessado {
  id: string;
  nome: string;
  status: string;
  equipe_id: string | null;
  corretor_id: string | null;
  imobiliaria_id: string;
}

export interface ContextoLead {
  usuario: UsuarioOperador;
  lead: LeadAcessado;
  admin: ReturnType<typeof createSupabaseAdmin>;
}

function erro(codigo: string, status: number) {
  return NextResponse.json({ erro: codigo }, { status });
}

export async function acessarLead(
  leadId: string
): Promise<ContextoLead | NextResponse> {
  if (isMockMode) return erro("supabase_nao_configurado", 503);
  if (!UUID_RE.test(leadId)) return erro("lead_nao_encontrado", 404);

  const sb = createSupabaseServer();
  const {
    data: { user },
    error: authError,
  } = await sb.auth.getUser();
  if (authError || !user) return erro("nao_autenticado", 401);

  const { data: u } = await sb
    .from("usuarios")
    .select("id, imobiliaria_id, role, equipe_id, nome")
    .eq("auth_user_id", user.id)
    .eq("ativo", true)
    .single();

  if (!u?.imobiliaria_id) return erro("usuario_sem_imobiliaria", 403);

  const usuario: UsuarioOperador = {
    id: String(u.id),
    imobiliaria_id: String(u.imobiliaria_id),
    role: u.role as UsuarioOperador["role"],
    equipe_id: u.equipe_id ? String(u.equipe_id) : null,
    nome: String(u.nome ?? ""),
  };

  if (!["admin", "gestor", "corretor"].includes(usuario.role)) {
    return erro("sem_permissao", 403);
  }

  let admin: ReturnType<typeof createSupabaseAdmin>;
  try {
    admin = createSupabaseAdmin();
  } catch {
    return erro("servico_indisponivel", 503);
  }

  const { data: l } = await admin
    .from("leads")
    .select("id, nome, status, equipe_id, corretor_id, imobiliaria_id")
    .eq("id", leadId)
    .eq("imobiliaria_id", usuario.imobiliaria_id)
    .maybeSingle();

  if (!l) return erro("lead_nao_encontrado", 404);

  const lead: LeadAcessado = {
    id: String(l.id),
    nome: String(l.nome ?? ""),
    status: String(l.status ?? "novo"),
    equipe_id: l.equipe_id ? String(l.equipe_id) : null,
    corretor_id: l.corretor_id ? String(l.corretor_id) : null,
    imobiliaria_id: String(l.imobiliaria_id),
  };

  if (usuario.role === "gestor") {
    if (!usuario.equipe_id || lead.equipe_id !== usuario.equipe_id) {
      return erro("sem_permissao", 403);
    }
  }

  if (usuario.role === "corretor") {
    const { data: corretor } = await admin
      .from("corretores")
      .select("id")
      .eq("usuario_id", usuario.id)
      .eq("imobiliaria_id", usuario.imobiliaria_id)
      .maybeSingle();
    if (!corretor || lead.corretor_id !== String(corretor.id)) {
      return erro("sem_permissao", 403);
    }
  }

  return { usuario, lead, admin };
}
