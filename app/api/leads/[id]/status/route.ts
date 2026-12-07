import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createSupabaseServer } from "@/lib/supabase-server";
import { createSupabaseAdmin } from "@/lib/supabase-admin";
import { isMockMode } from "@/lib/supabase";
import { LeadStatus, TODOS_STATUS } from "@/lib/types";
import { estadoDoChecklist, type EventoChecklist } from "@/lib/checklist";

const STATUS_VALIDOS: LeadStatus[] = TODOS_STATUS;

export async function PATCH(
  req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  if (isMockMode) {
    return NextResponse.json(
      { erro: "supabase_nao_configurado" },
      { status: 503 }
    );
  }

  // 1. Autenticação
  const sbServer = createSupabaseServer();
  const {
    data: { user },
    error: authError,
  } = await sbServer.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ erro: "nao_autenticado" }, { status: 401 });
  }

  // 2. Buscar perfil do usuário autenticado
  const { data: usuario } = await sbServer
    .from("usuarios")
    .select("id, imobiliaria_id, role, equipe_id")
    .eq("auth_user_id", user.id)
    .eq("ativo", true)
    .single();

  if (!usuario?.imobiliaria_id) {
    return NextResponse.json(
      { erro: "usuario_sem_imobiliaria" },
      { status: 403 }
    );
  }

  // 2b. Deny-by-default: apenas admin, gestor e corretor podem alterar status.
  //     Captador cadastra leads mas não opera o pipeline — bloqueado aqui,
  //     antes de qualquer validação de payload ou chamada à RPC com service_role.
  const ROLES_PERMITIDOS_STATUS = ["admin", "gestor", "corretor"] as const;
  if (
    !ROLES_PERMITIDOS_STATUS.includes(
      usuario.role as (typeof ROLES_PERMITIDOS_STATUS)[number]
    )
  ) {
    return NextResponse.json({ erro: "sem_permissao" }, { status: 403 });
  }

  // 3. Validar payload
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ erro: "payload_invalido" }, { status: 400 });
  }

  const status_novo =
    typeof body.status_novo === "string" ? body.status_novo : "";

  if (!STATUS_VALIDOS.includes(status_novo as LeadStatus)) {
    return NextResponse.json({ erro: "status_invalido" }, { status: 400 });
  }

  const lead_id = params.id;
  const admin = createSupabaseAdmin();

  const { data: leadAtual } = await admin
    .from("leads")
    .select("status, equipe_id, corretor_id")
    .eq("id", lead_id)
    .eq("imobiliaria_id", usuario.imobiliaria_id)
    .maybeSingle();

  if (!leadAtual) {
    return NextResponse.json({ erro: "lead_nao_encontrado" }, { status: 404 });
  }

  // 4a. Se gestor, validar que o lead pertence à própria equipe
  if (usuario.role === "gestor") {
    if (!usuario.equipe_id) {
      return NextResponse.json({ erro: "gestor_sem_equipe" }, { status: 403 });
    }
    if (leadAtual.equipe_id !== usuario.equipe_id) {
      return NextResponse.json({ erro: "sem_permissao" }, { status: 403 });
    }
  }

  // 4b. Se corretor, verificar que o lead pertence a ele
  if (usuario.role === "corretor") {
    const { data: corretor } = await admin
      .from("corretores")
      .select("id")
      .eq("usuario_id", usuario.id)
      .eq("imobiliaria_id", usuario.imobiliaria_id)
      .maybeSingle();

    if (!corretor || leadAtual.corretor_id !== corretor.id) {
      return NextResponse.json({ erro: "sem_permissao" }, { status: 403 });
    }
  }

  // 4c. Venda Concluída: só o gestor (ou o administrador) leva o lead para
  //     essa etapa e só ele tira o lead de lá. É o que faz o valor da venda
  //     contar no ranking e no VGV (gatilho da migration 014).
  const ehGestorOuAdmin = usuario.role === "admin" || usuario.role === "gestor";
  if (leadAtual.status === "venda_concluida" && !ehGestorOuAdmin) {
    return NextResponse.json({ erro: "venda_concluida_travada" }, { status: 403 });
  }

  if (status_novo === "venda_concluida") {
    if (!ehGestorOuAdmin) {
      return NextResponse.json({ erro: "so_gestor_conclui" }, { status: 403 });
    }
    if (leadAtual.status !== "fechado") {
      return NextResponse.json({ erro: "precisa_estar_fechado" }, { status: 409 });
    }

    const [{ data: venda }, { data: eventos, error: erroEventos }] = await Promise.all([
      admin
        .from("vendas")
        .select("id")
        .eq("lead_id", lead_id)
        .eq("imobiliaria_id", usuario.imobiliaria_id)
        .limit(1)
        .maybeSingle(),
      admin
        .from("historico_leads")
        .select("dados, created_at")
        .eq("lead_id", lead_id)
        .eq("tipo_evento", "anotacao"),
    ]);

    if (!venda) {
      return NextResponse.json({ erro: "venda_nao_registrada" }, { status: 409 });
    }
    if (erroEventos) {
      console.error("[PATCH status] checklist:", erroEventos.message);
      return NextResponse.json({ erro: "erro_interno" }, { status: 500 });
    }
    const checklist = estadoDoChecklist((eventos ?? []) as EventoChecklist[]);
    if (checklist.some((e) => !e.marcado)) {
      return NextResponse.json({ erro: "checklist_incompleto" }, { status: 409 });
    }
  }

  // 5. Chamar RPC atômica
  const { data, error: rpcError } = await admin.rpc("alterar_status_lead", {
    p: {
      lead_id,
      status_novo,
      imobiliaria_id: usuario.imobiliaria_id,
      usuario_id: usuario.id,
    },
  });

  if (rpcError) {
    console.error(
      "[PATCH /api/leads/[id]/status] RPC error:",
      rpcError.message
    );
    // Etapa nova ainda não existe no banco (migration 014 pendente)
    if (status_novo === "venda_concluida" && rpcError.message.includes("enum")) {
      return NextResponse.json({ erro: "migration_pendente" }, { status: 503 });
    }
    return NextResponse.json({ erro: "erro_interno" }, { status: 500 });
  }

  const result = data as {
    status: string;
    lead_id?: string;
    status_anterior?: string;
    status_novo?: string;
  };

  if (result.status === "lead_nao_encontrado") {
    return NextResponse.json({ erro: "lead_nao_encontrado" }, { status: 404 });
  }

  if (result.status === "status_igual") {
    return NextResponse.json({ erro: "status_igual" }, { status: 409 });
  }

  if (status_novo === "venda_concluida" || leadAtual.status === "venda_concluida") {
    // O ranking e o VGV mudam junto
    revalidatePath("/ranking");
    revalidatePath("/");
  }

  return NextResponse.json(result, { status: 200 });
}
