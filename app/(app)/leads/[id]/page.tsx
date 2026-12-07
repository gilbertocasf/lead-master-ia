import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardHeader } from "@/components/ui/Card";
import { StatusPill } from "@/components/ui/StatusPill";
import { createSupabaseServer } from "@/lib/supabase-server";
import { isMockMode } from "@/lib/supabase";
import { fetchUsuarioAtual } from "@/lib/supabase-queries";
import { STATUS_LABEL, type LeadStatus } from "@/lib/types";
import { formatBRL } from "@/lib/format";
import { ContatoBotoes } from "@/components/lead/ContatoBotoes";
import { AnotacaoForm } from "@/components/lead/AnotacaoForm";
import { VendaModal, type VendaAtual } from "@/components/lead/VendaModal";
import { RemoverVendaButton } from "@/components/lead/RemoverVendaButton";
import { EditarLeadModal } from "@/components/lead/EditarLeadModal";
import { ChecklistVenda } from "@/components/lead/ChecklistVenda";
import { ehEventoChecklist, estadoDoChecklist, rotuloEtapa } from "@/lib/checklist";
import { StatusDropdown } from "@/components/pipeline/StatusDropdown";

export const dynamic = "force-dynamic";

export const metadata = { title: "Lead" };

const VAZIO = "Não informado";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CANAL_ROTULO: Record<string, string> = {
  manual: "Cadastro manual",
  meta_lead_ads: "Meta Lead Ads",
};

const CRIADO_POR_ROTULO: Record<string, string> = {
  sistema: "Sistema",
  formulario: "Formulário",
  webhook: "Integração",
  usuario: "Usuário",
};

const EVENTO_ROTULO: Record<string, string> = {
  lead_criado: "Lead criado",
  lead_roteado: "Encaminhado para a equipe",
  lead_distribuido: "Distribuído a um corretor",
  distribuicao_falhou: "Aguardando corretor",
  status_alterado: "Status alterado",
  lead_redistribuido: "Redistribuído",
  lead_reentrada: "Novo contato do mesmo telefone",
  anotacao: "Anotação",
  venda_registrada: "Venda registrada",
};

type Dados = Record<string, unknown>;

function texto(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function statusLabel(v: unknown): string {
  const s = texto(v);
  if (!s) return "Sem status";
  return STATUS_LABEL[s as LeadStatus] ?? s;
}

function quando(iso: string | null | undefined, vazio: string = VAZIO): string {
  if (!iso) return vazio;
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

function humanizar(chave: string): string {
  const s = chave.replace(/_/g, " ").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : chave;
}

function valorTexto(v: unknown): string {
  if (Array.isArray(v)) return v.map(valorTexto).join(", ");
  if (v === null || v === undefined) return "Sem resposta";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

// Aceita objeto {pergunta: resposta} ou lista [{name, values}] (formato da Meta)
function respostasComoLista(v: unknown): { pergunta: string; resposta: string }[] {
  if (!v) return [];
  if (Array.isArray(v)) {
    return v
      .map((item) => {
        const o = (item ?? {}) as Dados;
        const nome = texto(o.name) ?? texto(o.pergunta);
        if (!nome) return null;
        return { pergunta: humanizar(nome), resposta: valorTexto(o.values ?? o.resposta ?? o.value) };
      })
      .filter((x): x is { pergunta: string; resposta: string } => x !== null);
  }
  if (typeof v === "object") {
    return Object.entries(v as Dados).map(([k, val]) => ({ pergunta: humanizar(k), resposta: valorTexto(val) }));
  }
  return [];
}

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">{rotulo}</div>
      <div className="mt-0.5 break-words text-sm text-ink">{children}</div>
    </div>
  );
}

export default async function LeadDetalhePage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (isMockMode || !UUID_RE.test(params.id)) notFound();

  const sb = createSupabaseServer();

  // Consulta 1: colunas base (RLS decide se o perfil enxerga o lead)
  const { data: lead } = await sb
    .from("leads")
    .select(
      "id, nome, telefone, origem, interesse, faixa_valor, equipe_id, corretor_id, status, observacoes, created_at, distribuido_em"
    )
    .eq("id", params.id)
    .maybeSingle();

  if (!lead) notFound();

  // Gestor só vê leads da própria equipe (mesmo antes da migration 009 na RLS).
  const usuario = await fetchUsuarioAtual();
  if (
    usuario?.role === "gestor" &&
    (!usuario.equipeId || String(lead.equipe_id ?? "") !== usuario.equipeId)
  ) {
    notFound();
  }

  // Consulta 2: colunas da Meta (podem não existir antes da migration 010)
  let meta: Dados | null = null;
  {
    const { data, error } = await sb
      .from("leads")
      .select(
        "canal, plataforma, meta_form_id, meta_ad_id, meta_campaign_id, meta_ad_nome, meta_campanha_nome, meta_criado_em, respostas_formulario"
      )
      .eq("id", params.id)
      .maybeSingle();
    if (!error && data) meta = data as Dados;
  }

  // Venda do lead (a coluna imovel chega com a migration 012)
  let venda: VendaAtual | null = null;
  {
    const comImovel = await sb
      .from("vendas")
      .select("valor_vgv, data_venda, imovel")
      .eq("lead_id", params.id)
      .limit(1)
      .maybeSingle();
    let row = comImovel.data as Dados | null;
    if (comImovel.error) {
      const semImovel = await sb
        .from("vendas")
        .select("valor_vgv, data_venda")
        .eq("lead_id", params.id)
        .limit(1)
        .maybeSingle();
      row = semImovel.data as Dados | null;
    }
    if (row) {
      venda = {
        valor: Number(row.valor_vgv ?? 0),
        imovel: texto(row.imovel),
        dataVenda: String(row.data_venda ?? "").slice(0, 10),
      };
    }
  }

  const podeOperar =
    usuario?.role === "admin" || usuario?.role === "gestor" || usuario?.role === "corretor";
  const podeRemoverVenda = usuario?.role === "admin" || usuario?.role === "gestor";
  // Venda Concluída: só gestor e administrador concluem e mexem depois
  const podeConcluir = usuario?.role === "admin" || usuario?.role === "gestor";

  const [histRes, equipeRes, corretorRes] = await Promise.all([
    sb
      .from("historico_leads")
      .select("id, tipo_evento, descricao, dados, criado_por, created_at")
      .eq("lead_id", params.id)
      .order("created_at", { ascending: false }),
    lead.equipe_id
      ? sb.from("equipes").select("id, nome").eq("id", lead.equipe_id).maybeSingle()
      : Promise.resolve({ data: null }),
    lead.corretor_id
      ? sb.from("corretores").select("id, nome").eq("id", lead.corretor_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const historico = (histRes.data ?? []) as {
    id: string;
    tipo_evento: string;
    descricao: string | null;
    dados: Dados | null;
    criado_por: string | null;
    created_at: string;
  }[];
  const checklist = estadoDoChecklist(historico);
  const equipeNome = equipeRes.data ? String((equipeRes.data as Dados).nome) : null;
  const corretorNome = corretorRes.data ? String((corretorRes.data as Dados).nome) : null;

  const canal = texto(meta?.canal) ?? "manual";
  const ehMeta = canal === "meta_lead_ads";
  const status = lead.status as LeadStatus;
  const respostas = respostasComoLista(meta?.respostas_formulario);

  function detalheEvento(tipo: string, d: Dados): string | null {
    const partes: string[] = [];
    const corretor = texto(d.corretor_nome);
    const motivo = texto(d.motivo);
    switch (tipo) {
      case "lead_criado": {
        const c = texto(d.canal);
        if (c) partes.push(`Canal: ${CANAL_ROTULO[c] ?? c}`);
        const o = texto(d.origem);
        if (o) partes.push(`Origem: ${o}`);
        break;
      }
      case "lead_roteado": {
        const eq = texto(d.equipe_nome);
        if (eq) partes.push(`Equipe: ${eq}`);
        break;
      }
      case "lead_distribuido":
      case "lead_redistribuido":
        if (corretor) partes.push(`Corretor: ${corretor}`);
        if (motivo === "fila") partes.push("Saiu da fila de espera");
        break;
      case "distribuicao_falhou":
        partes.push(
          motivo === "sem_corretor_em_plantao"
            ? "Nenhum corretor em plantão na equipe; o lead aguarda na fila"
            : "Não foi possível distribuir agora"
        );
        break;
      case "status_alterado":
        partes.push(`${statusLabel(d.status_anterior)} → ${statusLabel(d.status_novo)}`);
        break;
      case "venda_registrada": {
        if (d.removida === true) {
          partes.push("Venda removida");
        } else {
          const v = Number(d.valor);
          if (Number.isFinite(v) && v > 0) partes.push(formatBRL(v));
          const im = texto(d.imovel);
          if (im) partes.push(im);
          if (d.corrigida === true) partes.push("valor corrigido");
        }
        break;
      }
      case "lead_reentrada": {
        const c = texto(d.canal);
        if (c) partes.push(`Canal: ${CANAL_ROTULO[c] ?? c}`);
        const o = texto(d.origem);
        if (o) partes.push(`Origem: ${o}`);
        partes.push("Nenhum lead novo foi criado");
        break;
      }
    }
    return partes.length ? partes.join(" · ") : null;
  }

  return (
    <>
      <Link
        href="/leads"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-muted transition-colors hover:text-ink"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6" />
        </svg>
        Voltar para leads
      </Link>

      <PageHeader
        eyebrow="Lead"
        title={String(lead.nome)}
        description={`Entrada em ${quando(lead.created_at)}`}
        action={
          podeOperar ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-ink-faint">Status</span>
              <div className="w-40">
                <StatusDropdown
                  key={status}
                  leadId={String(lead.id)}
                  leadNome={String(lead.nome)}
                  statusAtual={status}
                  podeConcluir={podeConcluir}
                />
              </div>
            </div>
          ) : (
            <StatusPill status={status} />
          )
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <Card>
            <CardHeader
              title="Dados do lead"
              action={
                podeOperar ? (
                  <EditarLeadModal
                    leadId={String(lead.id)}
                    perdido={status === "perdido"}
                    dados={{
                      nome: String(lead.nome ?? ""),
                      telefone: String(lead.telefone ?? ""),
                      interesse: String(lead.interesse ?? ""),
                      faixa_valor: String(lead.faixa_valor ?? ""),
                      observacoes: String(lead.observacoes ?? ""),
                    }}
                  />
                ) : undefined
              }
            />
            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-1">
              <Campo rotulo="Telefone">
                {lead.telefone ?? VAZIO}
                <ContatoBotoes telefone={lead.telefone} />
              </Campo>
              <Campo rotulo="Origem">{lead.origem ?? VAZIO}</Campo>
              <Campo rotulo="Canal">{CANAL_ROTULO[canal] ?? canal}</Campo>
              <Campo rotulo="Interesse">{lead.interesse ?? VAZIO}</Campo>
              <Campo rotulo="Faixa de valor">{lead.faixa_valor ?? VAZIO}</Campo>
              <Campo rotulo="Equipe">{equipeNome ?? "Sem equipe"}</Campo>
              <Campo rotulo="Corretor">
                {lead.corretor_id === null ? (
                  <span className="text-warn">Na fila</span>
                ) : (
                  corretorNome ?? "Corretor inativo"
                )}
              </Campo>
              <Campo rotulo="Distribuído em">{quando(lead.distribuido_em, "Ainda não distribuído")}</Campo>
              {lead.observacoes && (
                <div className="sm:col-span-2 lg:col-span-1">
                  <Campo rotulo="Observações">
                    <span className="whitespace-pre-wrap">{lead.observacoes}</span>
                  </Campo>
                </div>
              )}
            </div>
          </Card>

          {podeOperar && (venda || (lead.corretor_id && status !== "perdido")) && (
            <Card>
              <CardHeader
                title="Venda"
                subtitle={
                  !venda
                    ? "Fechou negócio? Registre o valor. Ele entra no ranking quando o gestor concluir a venda."
                    : status === "venda_concluida"
                      ? "Venda concluída: o valor já conta no ranking e no VGV."
                      : "O valor entra no ranking quando o gestor concluir a venda."
                }
              />
              <div className="space-y-3 p-5">
                {venda ? (
                  <>
                    <div className="tnum font-display text-2xl font-bold text-win">
                      {formatBRL(venda.valor)}
                    </div>
                    {venda.imovel && <p className="text-sm text-ink">{venda.imovel}</p>}
                    <p className="text-xs text-ink-faint">
                      Vendido em{" "}
                      {venda.dataVenda
                        ? new Date(`${venda.dataVenda}T12:00:00`).toLocaleDateString("pt-BR")
                        : VAZIO}
                    </p>
                    {(status !== "venda_concluida" || podeConcluir) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <VendaModal leadId={String(lead.id)} leadNome={String(lead.nome)} vendaAtual={venda} />
                        {podeRemoverVenda && <RemoverVendaButton leadId={String(lead.id)} />}
                      </div>
                    )}
                  </>
                ) : (
                  <VendaModal leadId={String(lead.id)} leadNome={String(lead.nome)} />
                )}
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="Checklist da venda" subtitle="Marque cada etapa, na ordem, quando for concluída." />
            <ChecklistVenda
              leadId={String(lead.id)}
              etapas={checklist}
              podeMarcar={podeOperar}
              autorAtual={usuario?.nome ?? null}
              status={status}
              podeConcluir={podeConcluir}
              temVenda={Boolean(venda)}
            />
          </Card>

          {ehMeta && (
            <Card>
              <CardHeader title="Origem do anúncio" subtitle="Dados enviados pela Meta" />
              <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-1">
                <Campo rotulo="Plataforma">
                  {meta?.plataforma === "instagram"
                    ? "Instagram"
                    : meta?.plataforma === "facebook"
                      ? "Facebook"
                      : "Não informada"}
                </Campo>
                <Campo rotulo="Campanha">
                  {texto(meta?.meta_campanha_nome) ?? VAZIO}
                  {texto(meta?.meta_campaign_id) && (
                    <div className="tnum text-xs text-ink-faint">{texto(meta?.meta_campaign_id)}</div>
                  )}
                </Campo>
                <Campo rotulo="Anúncio">
                  {texto(meta?.meta_ad_nome) ?? VAZIO}
                  {texto(meta?.meta_ad_id) && (
                    <div className="tnum text-xs text-ink-faint">{texto(meta?.meta_ad_id)}</div>
                  )}
                </Campo>
                <Campo rotulo="Formulário">
                  <span className="tnum">{texto(meta?.meta_form_id) ?? VAZIO}</span>
                </Campo>
                <Campo rotulo="Preenchido na Meta em">{quando(texto(meta?.meta_criado_em))}</Campo>
              </div>
              {respostas.length > 0 && (
                <div className="border-t border-base-border p-5">
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-faint">
                    Respostas do formulário
                  </div>
                  <dl className="space-y-2.5">
                    {respostas.map((r, i) => (
                      <div key={`${r.pergunta}-${i}`}>
                        <dt className="text-xs text-ink-faint">{r.pergunta}</dt>
                        <dd className="break-words text-sm text-ink">{r.resposta}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </Card>
          )}
        </div>

        <Card className="lg:col-span-2">
          <CardHeader title="Linha do tempo" subtitle="Anotações e tudo o que aconteceu com este lead, do mais recente ao mais antigo." />
          {podeOperar && <AnotacaoForm leadId={String(lead.id)} />}
          {historico.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-ink-faint">
              Nenhum evento registrado para este lead.
            </div>
          ) : (
            <ol className="space-y-0 p-5">
              {historico.map((ev, i) => {
                const detalhe = detalheEvento(ev.tipo_evento, ev.dados ?? {});
                // Edição dos dados do lead: gravada como anotação com dados.edicao
                const edicao = ev.tipo_evento === "anotacao" && ev.dados?.edicao === true;
                // Etapa do checklist da venda: anotação com dados.checklist
                const etapaChecklist = ev.tipo_evento === "anotacao" && ehEventoChecklist(ev.dados);
                const etapaMarcada = etapaChecklist && ev.dados?.marcado === true;
                const ultimo = i === historico.length - 1;
                return (
                  <li key={ev.id} className="relative flex gap-4 pb-6 last:pb-0">
                    {!ultimo && <span className="absolute left-[5px] top-4 h-full w-px bg-base-border" aria-hidden />}
                    <span
                      className={`relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-base-surface ${
                        etapaChecklist
                          ? etapaMarcada
                            ? "bg-win"
                            : "bg-ink-faint"
                          : edicao
                          ? "bg-ink-muted"
                          : ev.tipo_evento === "anotacao"
                          ? "bg-gold"
                          : ev.tipo_evento === "venda_registrada"
                            ? "bg-win"
                            : "bg-action"
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="text-sm font-medium text-ink">
                          {etapaChecklist
                            ? etapaMarcada
                              ? "Etapa concluída"
                              : "Etapa desmarcada"
                            : edicao
                              ? "Dados alterados"
                              : EVENTO_ROTULO[ev.tipo_evento] ?? ev.tipo_evento}
                        </span>
                        <span className="tnum text-xs text-ink-faint">{quando(ev.created_at)}</span>
                      </div>
                      {etapaChecklist ? (
                        <p className="mt-0.5 text-sm text-ink-muted">{rotuloEtapa(ev.dados?.etapa)}</p>
                      ) : ev.tipo_evento === "anotacao" ? (
                        <p className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-base-raised/60 px-3 py-2 text-sm text-ink">
                          {ev.descricao}
                        </p>
                      ) : (
                        detalhe && <p className="mt-0.5 text-sm text-ink-muted">{detalhe}</p>
                      )}
                      {(texto(ev.dados?.autor_nome) || ev.criado_por) && (
                        <p className="mt-0.5 text-[11px] text-ink-faint">
                          Por:{" "}
                          {texto(ev.dados?.autor_nome) ??
                            CRIADO_POR_ROTULO[ev.criado_por ?? ""] ??
                            ev.criado_por}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}
