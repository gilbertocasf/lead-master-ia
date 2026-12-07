import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { exigirAdmin, PAPEIS, type Papel, UUID_RE } from "@/lib/acesso-admin";

function erro(codigo: string, status = 400) {
  return NextResponse.json({ erro: codigo }, { status });
}

// POST /api/usuarios — cria o acesso (login) de uma pessoa da imobiliária.
// Body: { nome, email, role, senha, equipe_id?, corretor_id? ("novo" ou id) }
//   gestor   → equipe_id obrigatório
//   corretor → corretor_id obrigatório: id de um corretor sem login ou
//              "novo" (cria o corretor na equipe_id informada, fora do plantão)
export async function POST(req: NextRequest) {
  const ctx = await exigirAdmin();
  if (ctx instanceof NextResponse) return ctx;
  const { operador, admin } = ctx;
  const imob = operador.imobiliaria_id;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return erro("payload_invalido");
  }

  const nome = typeof body.nome === "string" ? body.nome.trim().slice(0, 120) : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = (typeof body.role === "string" ? body.role : "") as Papel;
  const senha = typeof body.senha === "string" ? body.senha : "";
  const equipeId = typeof body.equipe_id === "string" ? body.equipe_id.trim() : "";
  const corretorEscolha = typeof body.corretor_id === "string" ? body.corretor_id.trim() : "";

  if (!nome) return erro("nome_obrigatorio");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erro("email_invalido");
  if (!PAPEIS.includes(role)) return erro("papel_invalido");
  if (senha.length < 6) return erro("senha_muito_curta");

  // Equipe (gestor, ou corretor novo)
  const precisaEquipe = role === "gestor" || (role === "corretor" && corretorEscolha === "novo");
  if (precisaEquipe) {
    if (!UUID_RE.test(equipeId)) return erro("equipe_obrigatoria");
    const { data: eq } = await admin
      .from("equipes")
      .select("id")
      .eq("id", equipeId)
      .eq("imobiliaria_id", imob)
      .eq("ativo", true)
      .maybeSingle();
    if (!eq) return erro("equipe_invalida");
  }

  // Corretor existente: precisa ser da imobiliária, ativo e sem login
  let corretorExistente: { id: string; equipe_id: string } | null = null;
  if (role === "corretor") {
    if (!corretorEscolha) return erro("corretor_obrigatorio");
    if (corretorEscolha !== "novo") {
      if (!UUID_RE.test(corretorEscolha)) return erro("corretor_invalido");
      const { data: c } = await admin
        .from("corretores")
        .select("id, equipe_id, usuario_id")
        .eq("id", corretorEscolha)
        .eq("imobiliaria_id", imob)
        .eq("ativo", true)
        .maybeSingle();
      if (!c) return erro("corretor_invalido");
      if (c.usuario_id) return erro("corretor_ja_tem_acesso", 409);
      corretorExistente = { id: String(c.id), equipe_id: String(c.equipe_id) };
    }
  }

  // 1. Login no Supabase Auth (já confirmado: não depende de e-mail)
  const { data: authData, error: errAuth } = await admin.auth.admin.createUser({
    email,
    password: senha,
    email_confirm: true,
    user_metadata: { nome },
    // Obriga a criar senha própria no primeiro acesso (middleware → /primeiro-acesso)
    app_metadata: { trocar_senha: true },
  });
  if (errAuth || !authData?.user?.id) {
    const msg = (errAuth?.message ?? "").toLowerCase();
    if (msg.includes("already") || msg.includes("registered") || errAuth?.status === 422) {
      return erro("email_ja_cadastrado", 409);
    }
    if (msg.includes("password")) return erro("senha_fraca");
    console.error("[POST /api/usuarios] auth:", errAuth?.message);
    return erro("erro_interno", 500);
  }
  const authUserId = authData.user.id;

  // 2. Perfil em usuarios
  const { data: usuario, error: errUser } = await admin
    .from("usuarios")
    .insert({
      auth_user_id: authUserId,
      imobiliaria_id: imob,
      nome,
      email,
      role,
      ativo: true,
      equipe_id: role === "gestor" ? equipeId : null,
    })
    .select("id")
    .single();

  if (errUser || !usuario?.id) {
    await admin.auth.admin.deleteUser(authUserId);
    console.error("[POST /api/usuarios] usuarios:", errUser?.message);
    return erro("erro_interno", 500);
  }
  const usuarioId = String(usuario.id);

  // 3. Corretor: vincula o existente ou cria um novo já vinculado
  if (role === "corretor") {
    let errCorretor: { message: string; code?: string } | null = null;
    if (corretorExistente) {
      const { error } = await admin
        .from("corretores")
        .update({ usuario_id: usuarioId })
        .eq("id", corretorExistente.id)
        .is("usuario_id", null);
      errCorretor = error;
    } else {
      const { data: ultima } = await admin
        .from("corretores")
        .select("ordem_plantao")
        .eq("equipe_id", equipeId)
        .order("ordem_plantao", { ascending: false })
        .limit(1)
        .maybeSingle();
      const { error } = await admin.from("corretores").insert({
        nome,
        email,
        equipe_id: equipeId,
        imobiliaria_id: imob,
        ordem_plantao: (ultima?.ordem_plantao ?? 0) + 1,
        em_plantao: false,
        ativo: true,
        usuario_id: usuarioId,
      });
      errCorretor = error;
    }

    if (errCorretor) {
      await admin.from("usuarios").delete().eq("id", usuarioId);
      await admin.auth.admin.deleteUser(authUserId);
      if (errCorretor.code === "23505") return erro("email_corretor_existente", 409);
      console.error("[POST /api/usuarios] corretor:", errCorretor.message);
      return erro("erro_interno", 500);
    }
  }

  revalidatePath("/acessos");
  revalidatePath("/corretores");
  return NextResponse.json({ ok: true, usuario_id: usuarioId }, { status: 201 });
}
