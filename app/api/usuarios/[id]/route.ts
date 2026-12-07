import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { exigirAdmin, UUID_RE } from "@/lib/acesso-admin";

function erro(codigo: string, status = 400) {
  return NextResponse.json({ erro: codigo }, { status });
}

// Bloqueio do login no Supabase Auth (≈ 100 anos) ao desativar
const BLOQUEIO = "876000h";

// PATCH /api/usuarios/[id]
// Body:
//   { acao: "desativar" }                      → bloqueia o login e tira do plantão
//   { acao: "reativar" }                       → libera o login de novo
//   { acao: "redefinir_senha", senha }         → define uma senha provisória
//   { acao: "editar", nome?, role?, equipe_id? } → muda nome, papel ou equipe
//      (papel só entre admin, gestor e captador; corretor tem acesso próprio)
export async function PATCH(
  req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id } = await props.params;
  if (!UUID_RE.test(id)) return erro("usuario_nao_encontrado", 404);

  const ctx = await exigirAdmin();
  if (ctx instanceof NextResponse) return ctx;
  const { operador, admin } = ctx;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return erro("payload_invalido");
  }
  const acao = typeof body.acao === "string" ? body.acao : "";

  const { data: alvo } = await admin
    .from("usuarios")
    .select("id, auth_user_id, role, ativo, equipe_id")
    .eq("id", id)
    .eq("imobiliaria_id", operador.imobiliaria_id)
    .maybeSingle();
  if (!alvo) return erro("usuario_nao_encontrado", 404);

  const ehVoceMesmo = String(alvo.id) === operador.id;
  const authId = String(alvo.auth_user_id);

  if (acao === "desativar") {
    if (ehVoceMesmo) return erro("nao_pode_desativar_a_si_mesmo");
    const { error } = await admin.from("usuarios").update({ ativo: false }).eq("id", alvo.id);
    if (error) return erro("erro_interno", 500);
    await admin.auth.admin.updateUserById(authId, { ban_duration: BLOQUEIO });
    // Sem acesso ao sistema, não deve receber leads
    await admin
      .from("corretores")
      .update({ em_plantao: false })
      .eq("usuario_id", alvo.id)
      .eq("imobiliaria_id", operador.imobiliaria_id);
  } else if (acao === "reativar") {
    const { error } = await admin.from("usuarios").update({ ativo: true }).eq("id", alvo.id);
    if (error) return erro("erro_interno", 500);
    await admin.auth.admin.updateUserById(authId, { ban_duration: "none" });
  } else if (acao === "redefinir_senha") {
    const senha = typeof body.senha === "string" ? body.senha : "";
    if (senha.length < 6) return erro("senha_muito_curta");
    const { error } = await admin.auth.admin.updateUserById(authId, {
      password: senha,
      // Senha provisória: obriga a criar uma nova no próximo acesso
      app_metadata: { trocar_senha: true },
    });
    if (error) {
      console.error("[PATCH /api/usuarios] senha:", error.message);
      return erro(error.message.toLowerCase().includes("password") ? "senha_fraca" : "erro_interno", 400);
    }
  } else if (acao === "editar") {
    const mudancas: Record<string, unknown> = {};

    if (typeof body.nome === "string") {
      const nome = body.nome.trim().slice(0, 120);
      if (!nome) return erro("nome_obrigatorio");
      mudancas.nome = nome;
    }

    const roleAtual = String(alvo.role);
    const roleNovo = typeof body.role === "string" && body.role ? body.role : roleAtual;
    if (roleNovo !== roleAtual) {
      if (ehVoceMesmo) return erro("nao_pode_mudar_proprio_papel");
      const permitidos = ["admin", "gestor", "captador"];
      if (!permitidos.includes(roleAtual) || !permitidos.includes(roleNovo)) {
        return erro("papel_corretor_fixo");
      }
      mudancas.role = roleNovo;
    }

    if (roleNovo === "gestor") {
      const equipeId =
        typeof body.equipe_id === "string" && body.equipe_id
          ? body.equipe_id
          : alvo.equipe_id
            ? String(alvo.equipe_id)
            : "";
      if (!UUID_RE.test(equipeId)) return erro("equipe_obrigatoria");
      const { data: eq } = await admin
        .from("equipes")
        .select("id")
        .eq("id", equipeId)
        .eq("imobiliaria_id", operador.imobiliaria_id)
        .eq("ativo", true)
        .maybeSingle();
      if (!eq) return erro("equipe_invalida");
      mudancas.equipe_id = equipeId;
    } else if (roleNovo !== roleAtual) {
      mudancas.equipe_id = null;
    }

    if (Object.keys(mudancas).length === 0) return NextResponse.json({ ok: true });

    const { error } = await admin.from("usuarios").update(mudancas).eq("id", alvo.id);
    if (error) {
      console.error("[PATCH /api/usuarios] editar:", error.message);
      return erro("erro_interno", 500);
    }
    if (typeof mudancas.nome === "string" && roleAtual === "corretor") {
      await admin
        .from("corretores")
        .update({ nome: mudancas.nome })
        .eq("usuario_id", alvo.id)
        .eq("imobiliaria_id", operador.imobiliaria_id);
    }
  } else {
    return erro("acao_invalida");
  }

  revalidatePath("/acessos");
  revalidatePath("/corretores");
  return NextResponse.json({ ok: true });
}

// DELETE /api/usuarios/[id] → apaga o acesso de vez (só o administrador).
// Apaga o login no Supabase Auth; a linha em usuarios vai junto (ON DELETE
// CASCADE em auth_user_id). O que estava ligado ao acesso fica guardado e só
// perde o vínculo (ON DELETE SET NULL): leads (captador_id), vendas,
// histórico, escala e o cadastro de corretor (usuario_id), que volta para a
// lista de corretores sem login. O corretor sai do plantão, como ao desativar.
// Ninguém exclui o próprio acesso, então sempre sobra pelo menos um admin.
export async function DELETE(
  _req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id } = await props.params;
  if (!UUID_RE.test(id)) return erro("usuario_nao_encontrado", 404);

  const ctx = await exigirAdmin();
  if (ctx instanceof NextResponse) return ctx;
  const { operador, admin } = ctx;

  const { data: alvo } = await admin
    .from("usuarios")
    .select("id, auth_user_id")
    .eq("id", id)
    .eq("imobiliaria_id", operador.imobiliaria_id)
    .maybeSingle();
  if (!alvo) return erro("usuario_nao_encontrado", 404);
  if (String(alvo.id) === operador.id) return erro("nao_pode_excluir_a_si_mesmo");

  // Sem acesso ao sistema, não deve receber leads
  await admin
    .from("corretores")
    .update({ em_plantao: false })
    .eq("usuario_id", alvo.id)
    .eq("imobiliaria_id", operador.imobiliaria_id);

  const { error: erroAuth } = await admin.auth.admin.deleteUser(String(alvo.auth_user_id));
  if (erroAuth && !/not.?found/i.test(erroAuth.message)) {
    console.error("[DELETE /api/usuarios] auth:", erroAuth.message);
    return erro("erro_interno", 500);
  }

  // Normalmente já foi junto com o login; garante caso o vínculo não apague.
  const { error: erroLinha } = await admin
    .from("usuarios")
    .delete()
    .eq("id", alvo.id)
    .eq("imobiliaria_id", operador.imobiliaria_id);
  if (erroLinha) {
    console.error("[DELETE /api/usuarios] usuarios:", erroLinha.code, erroLinha.message);
    return erro("erro_interno", 500);
  }

  revalidatePath("/acessos");
  revalidatePath("/corretores");
  return NextResponse.json({ ok: true });
}
