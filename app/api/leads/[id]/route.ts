import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { acessarLead } from "@/lib/acesso-lead";

// Excluir um lead de vez (ex.: a pessoa já comprou e não quer mais contato).
// Quem pode: administrador (qualquer lead), gestor (leads da equipe dele) e o
// corretor que está atendendo o lead. As regras estão em acessarLead.
// O histórico do lead (anotações e mudanças de etapa) é apagado junto
// (ON DELETE CASCADE). Vendas já registradas continuam no ranking e no VGV,
// só perdem o vínculo com o lead (ON DELETE SET NULL).
export async function DELETE(
  _req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id } = await props.params;
  const ctx = await acessarLead(id);
  if (ctx instanceof NextResponse) return ctx;

  const { admin, lead, usuario } = ctx;
  const { data: apagados, error } = await admin
    .from("leads")
    .delete()
    .eq("id", lead.id)
    .eq("imobiliaria_id", usuario.imobiliaria_id)
    .select("id");

  if (error) {
    console.error("[DELETE /api/leads/[id]]", error.code, error.message);
    return NextResponse.json({ erro: "erro_interno" }, { status: 500 });
  }
  if (!apagados || apagados.length === 0) {
    return NextResponse.json({ erro: "lead_nao_encontrado" }, { status: 404 });
  }

  revalidatePath("/");
  revalidatePath("/leads");
  revalidatePath("/pipeline");
  revalidatePath("/ranking");
  revalidatePath("/corretores");

  return NextResponse.json({ status: "ok" }, { status: 200 });
}
