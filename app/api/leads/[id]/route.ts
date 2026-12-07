import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { acessarLead } from "@/lib/acesso-lead";
import { normalizarTelefone, telefoneValido } from "@/lib/telefone";

// Campos que podem ser editados depois do cadastro, com o limite de tamanho.
const CAMPOS = {
  nome: { rotulo: "Nome", limite: 200, obrigatorio: true },
  telefone: { rotulo: "Telefone", limite: 40, obrigatorio: true },
  interesse: { rotulo: "Interesse", limite: 300, obrigatorio: false },
  faixa_valor: { rotulo: "Faixa de valor", limite: 120, obrigatorio: false },
  observacoes: { rotulo: "Observações", limite: 2000, obrigatorio: false },
} as const;
type CampoEditavel = keyof typeof CAMPOS;

const mostrar = (v: string | null) => (v ? v : "(vazio)");

// Editar os dados de um lead (ex.: o cliente mudou a faixa de valor).
// Quem pode: as mesmas pessoas que podem excluir (ver acessarLead): admin,
// gestor da equipe e o corretor que está atendendo o lead.
// Só os campos enviados mudam. Cada edição vira um registro na linha do tempo
// (tipo "anotacao" com dados.edicao = true, sem precisar de migration).
// Nos leads perdidos, as observações são o motivo da perda mostrado no pipeline.
export async function PATCH(
  req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id } = await props.params;
  const ctx = await acessarLead(id);
  if (ctx instanceof NextResponse) return ctx;
  const { admin, lead, usuario } = ctx;

  let body: Record<string, unknown>;
  try {
    const json: unknown = await req.json();
    if (typeof json !== "object" || json === null || Array.isArray(json)) throw new Error();
    body = json as Record<string, unknown>;
  } catch {
    return NextResponse.json({ erro: "payload_invalido" }, { status: 400 });
  }

  // Valores pedidos (só os campos presentes no corpo)
  const pedidos: Partial<Record<CampoEditavel, string | null>> = {};
  for (const campo of Object.keys(CAMPOS) as CampoEditavel[]) {
    if (!(campo in body)) continue;
    const bruto = body[campo];
    if (bruto !== null && typeof bruto !== "string") {
      return NextResponse.json({ erro: "payload_invalido" }, { status: 400 });
    }
    const valor = typeof bruto === "string" ? bruto.trim() : "";
    const regra = CAMPOS[campo];
    if (!valor && regra.obrigatorio) {
      return NextResponse.json({ erro: `${campo}_obrigatorio` }, { status: 400 });
    }
    if (valor.length > regra.limite) {
      return NextResponse.json({ erro: `${campo}_muito_longo` }, { status: 400 });
    }
    pedidos[campo] = valor || null;
  }
  if (Object.keys(pedidos).length === 0) {
    return NextResponse.json({ erro: "nada_para_alterar" }, { status: 400 });
  }

  let telefoneNormalizado: string | null = null;
  if (pedidos.telefone) {
    telefoneNormalizado = normalizarTelefone(pedidos.telefone);
    if (!telefoneValido(telefoneNormalizado)) {
      return NextResponse.json({ erro: "telefone_invalido" }, { status: 400 });
    }
  }

  // Valores atuais, para gravar só o que mudou e registrar o antes e depois
  const { data: atual, error: erroLer } = await admin
    .from("leads")
    .select("nome, telefone, interesse, faixa_valor, observacoes")
    .eq("id", lead.id)
    .eq("imobiliaria_id", usuario.imobiliaria_id)
    .maybeSingle();
  if (erroLer) {
    console.error("[PATCH /api/leads/[id]] ler:", erroLer.code, erroLer.message);
    return NextResponse.json({ erro: "erro_interno" }, { status: 500 });
  }
  if (!atual) return NextResponse.json({ erro: "lead_nao_encontrado" }, { status: 404 });

  const mudancas: Record<string, string | null> = {};
  const alteracoes: { campo: CampoEditavel; de: string | null; para: string | null }[] = [];
  for (const campo of Object.keys(pedidos) as CampoEditavel[]) {
    const antes = typeof atual[campo] === "string" && atual[campo].trim() ? String(atual[campo]).trim() : null;
    const depois = pedidos[campo] ?? null;
    if (antes === depois) continue;
    mudancas[campo] = depois;
    alteracoes.push({ campo, de: antes, para: depois });
  }
  if (alteracoes.length === 0) {
    return NextResponse.json({ status: "sem_mudanca" }, { status: 200 });
  }
  if ("telefone" in mudancas) mudancas.telefone_normalizado = telefoneNormalizado;

  const { error: erroGravar } = await admin
    .from("leads")
    .update(mudancas)
    .eq("id", lead.id)
    .eq("imobiliaria_id", usuario.imobiliaria_id);
  if (erroGravar) {
    if (erroGravar.code === "23505") {
      return NextResponse.json({ erro: "telefone_em_uso" }, { status: 409 });
    }
    console.error("[PATCH /api/leads/[id]] gravar:", erroGravar.code, erroGravar.message);
    return NextResponse.json({ erro: "erro_interno" }, { status: 500 });
  }

  // Linha do tempo: o que mudou, de quanto para quanto
  const descricao = alteracoes
    .map((a) =>
      a.campo === "observacoes"
        ? "Observações atualizadas"
        : `${CAMPOS[a.campo].rotulo}: ${mostrar(a.de)} → ${mostrar(a.para)}`
    )
    .join("\n");
  const { error: erroHist } = await admin.from("historico_leads").insert({
    lead_id: lead.id,
    imobiliaria_id: usuario.imobiliaria_id,
    tipo_evento: "anotacao",
    descricao,
    dados: { autor_nome: usuario.nome, autor_role: usuario.role, edicao: true, alteracoes },
    criado_por: "usuario",
  });
  if (erroHist) {
    // O lead já foi alterado; só o registro na linha do tempo falhou.
    console.error("[PATCH /api/leads/[id]] historico:", erroHist.code, erroHist.message);
  }

  revalidatePath(`/leads/${lead.id}`);
  revalidatePath("/leads");
  revalidatePath("/pipeline");
  revalidatePath("/");

  return NextResponse.json({ status: "ok", alterados: alteracoes.map((a) => a.campo) }, { status: 200 });
}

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
  // Venda concluída só sai pelas mãos do gestor ou do administrador
  if (lead.status === "venda_concluida" && usuario.role !== "admin" && usuario.role !== "gestor") {
    return NextResponse.json({ erro: "venda_concluida_travada" }, { status: 403 });
  }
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
