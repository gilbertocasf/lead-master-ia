import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { fetchTudoEscopado } from "@/lib/supabase-queries";
import { PIPELINE_ORDER, STATUS_LABEL, LeadStatus } from "@/lib/types";
import { StatusDropdown } from "@/components/pipeline/StatusDropdown";
import { PipelineSlaBadge } from "@/components/pipeline/PipelineSlaBadge";
import { StatusPill } from "@/components/ui/StatusPill";
import { ExcluirLeadButton } from "@/components/pipeline/ExcluirLeadButton";
import { isMockMode } from "@/lib/supabase";
import type { Lead } from "@/lib/types";

export const metadata = { title: "Pipeline" };

// Cada coluna mostra os mais recentes; o restante fica na lista de leads.
const LIMITE_COLUNA = 50;

// Funil + Perdidos no fim: quem foi perdido continua visível para um novo contato no futuro.
const COLUNAS: LeadStatus[] = [...PIPELINE_ORDER, "perdido"];
const TITULO_COLUNA: Partial<Record<LeadStatus, string>> = { perdido: "Perdidos" };

const COLUMN_ACCENT: Record<LeadStatus, string> = {
  novo: "#3B82F6",
  em_contato: "#F59E0B",
  visita: "#D4A636",
  potencial: "#8B5CF6",
  proposta: "#E8C875",
  fechado: "#22C55E",
  venda_concluida: "#14B8A6",
  perdido: "#EF4444",
};

export default async function PipelinePage() {
  const { dados, usuario, semEquipe, semCorretorVinculado, corretorId } =
    await fetchTudoEscopado();

  // Corretor sem vínculo
  if (semCorretorVinculado) {
    return (
      <>
        <PageHeader
          eyebrow="Acompanhamento"
          title="Pipeline"
          description="Acompanhamento por etapas do funil."
        />
        <div className="flex items-start gap-3 rounded-2xl border border-warn/30 bg-warn/10 px-5 py-4">
          <svg
            viewBox="0 0 24 24"
            className="mt-0.5 h-5 w-5 shrink-0 text-warn"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <div>
            <p className="text-sm font-semibold text-warn">Usuário não vinculado</p>
            <p className="mt-1 text-xs text-ink-muted">
              Seu acesso ainda não foi configurado. Solicite ajuste ao administrador.
            </p>
          </div>
        </div>
      </>
    );
  }

  if (semEquipe) {
    return (
      <>
        <PageHeader
          eyebrow="Acompanhamento"
          title="Pipeline"
          description="Movimente cada lead pelas etapas até o fechamento."
        />
        <div className="flex items-start gap-3 rounded-2xl border border-warn/30 bg-warn/10 px-5 py-4">
          <svg
            viewBox="0 0 24 24"
            className="mt-0.5 h-5 w-5 shrink-0 text-warn"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <div>
            <p className="text-sm font-semibold text-warn">Conta sem equipe vinculada</p>
            <p className="mt-1 text-xs text-ink-muted">
              Seu acesso ainda não foi configurado. Solicite ajuste ao administrador.
            </p>
          </div>
        </div>
      </>
    );
  }

  const isCorretor = usuario?.role === "corretor";
  const isCaptador = usuario?.role === "captador";
  const leads = dados.pistas;
  const getCorretor = (id: string | null) =>
    id ? dados.corretores.find((c) => c.id === id) ?? null : null;
  const getEquipe = (id: string) => dados.equipes.find((e) => e.id === id);

  // Lixeira: administrador, gestor da equipe do lead e o corretor que está atendendo.
  // A API confere de novo; aqui só decide se o botão aparece.
  const podeExcluir = (lead: Lead) => {
    if (isMockMode) return true;
    if (usuario?.role === "admin") return true;
    if (usuario?.role === "gestor") return Boolean(usuario.equipeId) && lead.equipeId === usuario.equipeId;
    if (usuario?.role === "corretor")
      return Boolean(corretorId) && lead.corretorId === corretorId && lead.status !== "venda_concluida";
    return false;
  };

  // Venda Concluída: só gestor e administrador levam o lead para lá (a API confere de novo)
  const podeConcluir = isMockMode || usuario?.role === "admin" || usuario?.role === "gestor";

  const eyebrow = isCorretor ? "Meu pipeline" : isCaptador ? "Acompanhamento (leitura)" : "Acompanhamento";
  const descricao = isCorretor
    ? "Acompanhe o andamento das suas oportunidades e mova cada lead pelas etapas do funil."
    : isCaptador
      ? "Visualize o andamento dos leads que você captou. Alterações de status são feitas pelo corretor ou gestor."
      : "Movimente cada lead pelas etapas até o fechamento. Cada mudança de status fica registrada no histórico do lead.";

  return (
    <>
      <PageHeader eyebrow={eyebrow} title="Pipeline" description={descricao} />

      <div className="flex gap-4 overflow-x-auto pb-4">
        {COLUNAS.map((status) => {
          const todos = leads.filter((l) => l.status === status);
          const cards = todos.slice(0, LIMITE_COLUNA);
          const ocultos = todos.length - cards.length;
          const accent = COLUMN_ACCENT[status];
          return (
            <div key={status} className="flex w-72 shrink-0 flex-col">
              <div className="mb-3 flex items-center justify-between rounded-xl border border-base-border bg-base-surface px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: accent }} />
                  <span className="text-sm font-semibold text-ink">{TITULO_COLUNA[status] ?? STATUS_LABEL[status]}</span>
                </div>
                <span className="tnum rounded-full bg-base-raised px-2 py-0.5 text-xs font-medium text-ink-muted">
                  {todos.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {cards.length === 0 && (
                  <div className="rounded-xl border border-dashed border-base-border py-6 text-center text-xs text-ink-faint">
                    Sem leads
                  </div>
                )}
                {cards.map((lead) => {
                  const corretor = getCorretor(lead.corretorId);
                  const equipe = getEquipe(lead.equipeId);
                  const detalhes = [lead.regiao, lead.faixaValor].filter(Boolean).join(" • ");
                  return (
                    <div
                      key={lead.id}
                      className="rounded-xl border border-base-border bg-base-surface p-3 shadow-card transition-colors hover:border-base-raised"
                    >
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <Link href={`/leads/${lead.id}`} className="min-w-0 break-words text-sm font-medium text-ink hover:text-action hover:underline">
                          {lead.nome}
                        </Link>
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: equipe?.cor }}
                          title={equipe?.nome ?? "Sem equipe"}
                        />
                      </div>
                      {lead.interesse && (
                        <p className="mb-3 text-xs text-ink-muted">{lead.interesse}</p>
                      )}
                      {detalhes && <div className="mb-3 text-xs text-ink-faint">{detalhes}</div>}
                      {lead.status === "perdido" && lead.motivoPerda && (
                        <p className="mb-3 line-clamp-2 text-xs text-loss/90" title={lead.motivoPerda}>
                          Motivo: {lead.motivoPerda}
                        </p>
                      )}
                      <div className="flex items-center justify-between border-t border-base-border pt-2.5">
                        {corretor ? (
                          <div className="flex items-center gap-2">
                            <Avatar iniciais={corretor.avatarIniciais} cor={equipe?.cor} size={24} />
                            <span className="text-xs text-ink-muted">
                              {corretor.nome.split(" ")[0]}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-warn">Aguardando distribuição</span>
                        )}
                      </div>
                      <div className="mt-2.5 flex items-center gap-2">
                        {isCaptador ? (
                          <StatusPill status={lead.status} />
                        ) : (
                          <div className="min-w-0 flex-1">
                            <StatusDropdown
                              leadId={lead.id}
                              leadNome={lead.nome}
                              statusAtual={lead.status}
                              podeConcluir={podeConcluir}
                            />
                          </div>
                        )}
                        {podeExcluir(lead) && <ExcluirLeadButton leadId={lead.id} leadNome={lead.nome} />}
                      </div>
                      {lead.status === "novo" && (
                        <div className="mt-2">
                          <PipelineSlaBadge lead={lead} />
                        </div>
                      )}
                    </div>
                  );
                })}
                {ocultos > 0 && (
                  <Link
                    href={`/leads?status=${status}`}
                    className="block rounded-xl border border-dashed border-base-border py-3 text-center text-xs text-ink-muted hover:border-action hover:text-action"
                  >
                    + {ocultos} {ocultos === 1 ? "lead" : "leads"} nesta etapa. Ver na lista
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
