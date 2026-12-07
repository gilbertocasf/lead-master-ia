import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { acessarLead } from "@/lib/acesso-lead";
import { funcaoAusente, RESPOSTA_MIGRATION_PENDENTE } from "@/lib/rpc";

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

function revalidar(leadId: string) {
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/leads");
  revalidatePath("/pipeline");
  revalidatePath("/ranking");
  revalidatePath("/");
}

// POST /api/leads/[id]/venda — registra (ou corrige) a venda do lead e marca
// o lead como "fechado". Só existe uma venda por lead: se já houver, atualiza.
// O valor só entra no ranking quando o gestor leva o lead para
// "Venda Concluída" (vendas.concluida_em, migration 014).
// Body: { valor: number, imovel?: string, data_venda?: "AAAA-MM-DD" }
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

  const valor = typeof body.valor === "number" ? body.valor : Number(body.valor);
  if (!Number.isFinite(valor) || valor <= 0 || valor > 1_000_000_000) {
    return NextResponse.json({ erro: "valor_invalido" }, { status: 400 });
  }
  const imovel =
    typeof body.imovel === "string" && body.imovel.trim()
      ? body.imovel.trim().slice(0, 300)
      : null;
  const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const dataVenda =
    typeof body.data_venda === "string" && DATA_RE.test(body.data_venda)
      ? body.data_venda
      : hoje;
  if (dataVenda > hoje) {
    return NextResponse.json({ erro: "data_futura" }, { status: 400 });
  }

  if (!lead.corretor_id) {
    return NextResponse.json({ erro: "lead_sem_corretor" }, { status: 409 });
  }
  if (lead.status === "perdido") {
    return NextResponse.json({ erro: "lead_perdido" }, { status: 409 });
  }
  // Venda já concluída pelo gestor: só gestor ou administrador corrige o valor
  const concluida = lead.status === "venda_concluida";
  if (concluida && usuario.role !== "admin" && usuario.role !== "gestor") {
    return NextResponse.json({ erro: "venda_concluida_travada" }, { status: 403 });
  }

  const { data: existente, error: errBusca } = await admin
    .from("vendas")
    .select("id")
    .eq("lead_id", lead.id)
    .eq("imobiliaria_id", lead.imobiliaria_id)
    .limit(1)
    .maybeSingle();

  if (errBusca) {
    if (funcaoAusente(errBusca)) {
      return NextResponse.json(RESPOSTA_MIGRATION_PENDENTE, { status: 503 });
    }
    console.error("[POST venda] busca:", errBusca.message);
    return NextResponse.json({ erro: "erro_interno" }, { status: 500 });
  }

  const registro = {
    valor_vgv: Math.round(valor * 100) / 100,
    imovel,
    data_venda: dataVenda,
    corretor_id: lead.corretor_id,
    usuario_id: usuario.id,
  };

  const { error: errGravar } = existente
    ? await admin.from("vendas").update(registro).eq("id", existente.id)
    : await admin.from("vendas").insert({
        ...registro,
        lead_id: lead.id,
        imobiliaria_id: lead.imobiliaria_id,
        // Lead já em Venda Concluída: a venda nova já conta no ranking
        ...(concluida ? { concluida_em: new Date().toISOString() } : {}),
      });

  if (errGravar) {
    if (funcaoAusente(errGravar)) {
      return NextResponse.json(RESPOSTA_MIGRATION_PENDENTE, { status: 503 });
    }
    console.error("[POST venda] gravar:", errGravar.message);
    return NextResponse.json({ erro: "erro_interno" }, { status: 500 });
  }

  // Marca o lead como fechado (a RPC registra a mudança no histórico).
  // Em Venda Concluída ele fica onde está.
  if (lead.status !== "fechado" && !concluida) {
    const { error: errStatus } = await admin.rpc("alterar_status_lead", {
      p: {
        lead_id: lead.id,
        status_novo: "fechado",
        imobiliaria_id: lead.imobiliaria_id,
        usuario_id: usuario.id,
      },
    });
    if (errStatus) {
      console.error("[POST venda] status:", errStatus.message);
    }
  }

  const { error: errHist } = await admin.from("historico_leads").insert({
    lead_id: lead.id,
    imobiliaria_id: lead.imobiliaria_id,
    tipo_evento: "venda_registrada",
    descricao: existente ? "Venda corrigida" : "Venda registrada",
    dados: {
      valor: registro.valor_vgv,
      imovel,
      data_venda: dataVenda,
      corrigida: Boolean(existente),
      autor_nome: usuario.nome,
    },
    criado_por: "usuario",
    usuario_id: usuario.id,
  });
  if (errHist) {
    console.error("[POST venda] histórico:", errHist.message);
  }

  revalidar(lead.id);
  return NextResponse.json({ ok: true, atualizada: Boolean(existente) }, { status: 200 });
}

// DELETE /api/leads/[id]/venda — remove a venda lançada por engano.
// Só administrador e gestor. O status do lead não muda.
export async function DELETE(
  _req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id } = await props.params;
  const ctx = await acessarLead(id);
  if (ctx instanceof NextResponse) return ctx;
  const { usuario, lead, admin } = ctx;

  if (usuario.role !== "admin" && usuario.role !== "gestor") {
    return NextResponse.json({ erro: "sem_permissao" }, { status: 403 });
  }

  const { data: apagadas, error } = await admin
    .from("vendas")
    .delete()
    .eq("lead_id", lead.id)
    .eq("imobiliaria_id", lead.imobiliaria_id)
    .select("id, valor_vgv");

  if (error) {
    console.error("[DELETE venda]", error.message);
    return NextResponse.json({ erro: "erro_interno" }, { status: 500 });
  }
  if (!apagadas || apagadas.length === 0) {
    return NextResponse.json({ erro: "venda_nao_encontrada" }, { status: 404 });
  }

  await admin.from("historico_leads").insert({
    lead_id: lead.id,
    imobiliaria_id: lead.imobiliaria_id,
    tipo_evento: "venda_registrada",
    descricao: "Venda removida",
    dados: {
      removida: true,
      valor: Number(apagadas[0].valor_vgv ?? 0),
      autor_nome: usuario.nome,
    },
    criado_por: "usuario",
    usuario_id: usuario.id,
  });

  revalidar(lead.id);
  return NextResponse.json({ ok: true }, { status: 200 });
}
