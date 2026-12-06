import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { acessarLead } from "@/lib/acesso-lead";
import { funcaoAusente, RESPOSTA_MIGRATION_PENDENTE } from "@/lib/rpc";

const LIMITE = 2000;

// POST /api/leads/[id]/anotacoes — grava uma anotação na linha do tempo do lead.
// Body: { texto: string }
export async function POST(
  req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id } = await props.params;
  const ctx = await acessarLead(id);
  if (ctx instanceof NextResponse) return ctx;
  const { usuario, lead, admin } = ctx;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ erro: "payload_invalido" }, { status: 400 });
  }

  const texto = typeof body.texto === "string" ? body.texto.trim() : "";
  if (!texto) {
    return NextResponse.json({ erro: "texto_obrigatorio" }, { status: 400 });
  }
  if (texto.length > LIMITE) {
    return NextResponse.json({ erro: "texto_muito_longo" }, { status: 400 });
  }

  const { error } = await admin.from("historico_leads").insert({
    lead_id: lead.id,
    imobiliaria_id: lead.imobiliaria_id,
    tipo_evento: "anotacao",
    descricao: texto,
    dados: { autor_nome: usuario.nome, autor_role: usuario.role },
    criado_por: "usuario",
    usuario_id: usuario.id,
  });

  if (error) {
    // CHECK antigo (migration 012 não aplicada) recusa o tipo 'anotacao'
    if (error.code === "23514" || funcaoAusente(error)) {
      return NextResponse.json(RESPOSTA_MIGRATION_PENDENTE, { status: 503 });
    }
    console.error("[POST /api/leads/[id]/anotacoes]", error.message);
    return NextResponse.json({ erro: "erro_interno" }, { status: 500 });
  }

  revalidatePath(`/leads/${lead.id}`);
  return NextResponse.json({ ok: true }, { status: 201 });
}
