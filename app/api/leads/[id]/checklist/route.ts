import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { acessarLead } from "@/lib/acesso-lead";
import { conferirOrdem, ehEtapa, estadoDoChecklist, rotuloEtapa, type EventoChecklist } from "@/lib/checklist";

// POST /api/leads/[id]/checklist — marca ou desmarca uma etapa do checklist da venda.
// Body: { etapa: "avaliacao" | …, marcado: boolean }
// Quem pode: admin, gestor da equipe e o corretor do lead (ver acessarLead).
// Ordem obrigatória: só marca a próxima etapa e só desmarca a última marcada.
// Cada mudança vira um registro na linha do tempo (ver lib/checklist.ts).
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
  const etapa = body.etapa;
  const marcado = body.marcado;
  if (!ehEtapa(etapa) || typeof marcado !== "boolean") {
    return NextResponse.json({ erro: "payload_invalido" }, { status: 400 });
  }
  // Venda concluída: o checklist fica travado. Para mudar, o gestor volta o lead para Fechado.
  if (lead.status === "venda_concluida") {
    return NextResponse.json({ erro: "venda_concluida_travada" }, { status: 409 });
  }

  // Estado atual a partir do histórico do lead
  const { data: eventos, error: erroLer } = await admin
    .from("historico_leads")
    .select("dados, created_at")
    .eq("lead_id", lead.id)
    .eq("tipo_evento", "anotacao");
  if (erroLer) {
    console.error("[POST /api/leads/[id]/checklist] ler:", erroLer.code, erroLer.message);
    return NextResponse.json({ erro: "erro_interno" }, { status: 500 });
  }
  const estado = estadoDoChecklist((eventos ?? []) as EventoChecklist[]);

  const problema = conferirOrdem(estado, etapa, marcado);
  if (problema) return NextResponse.json({ erro: problema }, { status: 409 });

  const rotulo = rotuloEtapa(etapa);
  const { error } = await admin.from("historico_leads").insert({
    lead_id: lead.id,
    imobiliaria_id: lead.imobiliaria_id,
    tipo_evento: "anotacao",
    descricao: marcado ? `Etapa concluída: ${rotulo}` : `Etapa desmarcada: ${rotulo}`,
    dados: {
      checklist: true,
      etapa,
      marcado,
      autor_nome: usuario.nome,
      autor_role: usuario.role,
    },
    criado_por: "usuario",
    usuario_id: usuario.id,
  });
  if (error) {
    console.error("[POST /api/leads/[id]/checklist] gravar:", error.code, error.message);
    return NextResponse.json({ erro: "erro_interno" }, { status: 500 });
  }

  revalidatePath(`/leads/${lead.id}`);
  return NextResponse.json({ ok: true }, { status: 201 });
}
