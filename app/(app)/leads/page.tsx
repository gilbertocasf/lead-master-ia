import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { DistribuirFilaButton } from "@/components/DistribuirFilaButton";
import { AtribuirLeadModal } from "@/components/AtribuirLeadModal";
import { Card, CardHeader } from "@/components/ui/Card";
import { StatusPill } from "@/components/ui/StatusPill";
import { Avatar } from "@/components/ui/Avatar";
import { NovoLeadModal } from "@/components/NovoLeadModal";
import { leadEncerrado } from "@/lib/types";
import {
  fetchTudoEscopado,
  getProximoPlantao,
} from "@/lib/supabase-queries";
import { timeAgo } from "@/lib/format";
import { FiltrosLeads, Paginacao } from "@/components/leads/FiltrosLeads";
import { ContatoBotoes } from "@/components/lead/ContatoBotoes";
import { aplicarFiltro, lerFiltro, paginar } from "@/lib/filtro-leads";

export const metadata = { title: "Leads" };

export default async function LeadsPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ dados, usuario, semEquipe, semCorretorVinculado }, sp] =
    await Promise.all([fetchTudoEscopado(), props.searchParams]);
  const filtro = lerFiltro(sp);

  // Corretor sem vínculo em corretores.usuario_id
  if (semCorretorVinculado) {
    return (
      <>
        <PageHeader
          eyebrow="Captação"
          title="Leads"
          description="Seus leads atribuídos."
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
          eyebrow="Captação"
          title="Leads"
          description="Cada lead cadastrado aqui ou recebido da Meta entra na fila da equipe e vai para o próximo corretor de plantão."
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
            <p className="text-sm font-semibold text-warn">
              Conta sem equipe vinculada
            </p>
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
  const leadsVisiveis = dados.pistas;
  const equipesVisiveis = dados.equipes;
  const corretoresParaModal = dados.corretores;

  const getEquipeInfo = (id: string) => dados.equipes.find((e) => e.id === id);

  // Busca, filtros e paginação (50 por página) da tabela de leads
  const filtrados = aplicarFiltro(leadsVisiveis, filtro);
  const pag = paginar(filtrados, filtro.pagina);
  const resumo = (total: number) =>
    filtrados.length === total
      ? `${total} ${total === 1 ? "lead" : "leads"} no total`
      : `${filtrados.length} de ${total} ${total === 1 ? "lead" : "leads"}`;
  const vazio = (semNada: string) =>
    leadsVisiveis.length === 0 ? semNada : "Nenhum lead encontrado com esses filtros.";

  // Painel do captador: mostra apenas seus leads + botão de cadastrar
  if (isCaptador) {
    return (
      <>
        <PageHeader
          eyebrow="Captação"
          title="Meus Leads"
          description="Leads captados por você. Acompanhe o status e o atendimento de cada oportunidade."
          action={
            <NovoLeadModal equipes={equipesVisiveis} corretores={[]} modoCaptador />
          }
        />

        <Card>
          <CardHeader title="Leads captados" subtitle={resumo(leadsVisiveis.length)} />
          <FiltrosLeads filtro={filtro} />
          <div className="overflow-x-auto">
            {pag.total === 0 ? (
              <div className="px-5 py-12 text-center text-sm text-ink-faint">
                <p>{vazio("Nenhum lead cadastrado ainda.")}</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-base-border text-left text-xs uppercase tracking-wider text-ink-faint">
                    <th className="px-5 py-3 font-medium">Lead</th>
                    <th className="px-5 py-3 font-medium">Origem</th>
                    <th className="hidden px-5 py-3 font-medium md:table-cell">Equipe</th>
                    <th className="hidden px-5 py-3 font-medium md:table-cell">Corretor</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="hidden px-5 py-3 font-medium sm:table-cell">Entrada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-base-border">
                  {pag.itens.map((lead) => {
                    const equipe = equipesVisiveis.find((e) => e.id === lead.equipeId);
                    const corretor = lead.corretorId
                      ? dados.corretores.find((c) => c.id === lead.corretorId) ?? null
                      : null;
                    return (
                      <tr key={lead.id} className="hover:bg-base-raised/40">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar iniciais={lead.nome.split(" ").map((n) => n[0]).slice(0, 2).join("")} cor={equipe?.cor} />
                            <div>
                              <div className="font-medium text-ink">{lead.nome}</div>
                              <div className="text-xs text-ink-muted">{lead.telefone}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3 text-ink-muted">{lead.origem}</td>
                        <td className="hidden px-5 py-3 md:table-cell">
                          <span className="inline-flex items-center gap-1.5 text-ink-muted">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: equipe?.cor }} />
                            {equipe?.nome ?? "Sem equipe"}
                          </span>
                        </td>
                        <td className="hidden px-5 py-3 text-ink-muted md:table-cell">
                          {lead.corretorId === null
                            ? <span className="text-warn">Aguardando</span>
                            : corretor
                              ? corretor.nome
                              : <span className="text-ink-faint">Corretor inativo</span>
                          }
                        </td>
                        <td className="px-5 py-3">
                          <StatusPill status={lead.status} />
                        </td>
                        <td className="hidden px-5 py-3 text-ink-faint sm:table-cell">
                          {timeAgo(lead.criadoEm)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <Paginacao filtro={filtro} {...pag} />
        </Card>
      </>
    );
  }

  // Painel do corretor: mostra apenas os próprios leads (sem fila) e deixa
  // cadastrar um cliente dele, que já fica com ele
  if (isCorretor) {
    return (
      <>
        <PageHeader
          eyebrow="Captação"
          title="Meus Leads"
          description="Leads atribuídos a você. Acompanhe o status e histórico de cada oportunidade."
          action={<NovoLeadModal equipes={equipesVisiveis} corretores={[]} modoCorretor />}
        />

        <Card>
          <CardHeader title="Leads atribuídos" subtitle={resumo(leadsVisiveis.length)} />
          <FiltrosLeads filtro={filtro} />
          <div className="overflow-x-auto">
            {pag.total === 0 ? (
              <div className="px-5 py-12 text-center text-sm text-ink-faint">
                {vazio("Nenhum lead atribuído ainda.")}
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-base-border text-left text-xs uppercase tracking-wider text-ink-faint">
                    <th className="px-5 py-3 font-medium">Lead</th>
                    <th className="px-5 py-3 font-medium">Origem</th>
                    <th className="hidden px-5 py-3 font-medium md:table-cell">Interesse</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="hidden px-5 py-3 font-medium sm:table-cell">Entrada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-base-border">
                  {pag.itens.map((lead) => {
                    const equipe = getEquipeInfo(lead.equipeId);
                    return (
                      <tr key={lead.id} className="hover:bg-base-raised/40">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <Avatar
                              iniciais={lead.nome.split(" ").map((n) => n[0]).slice(0, 2).join("")}
                              cor={equipe?.cor}
                            />
                            <div className="min-w-0 flex-1">
                              <Link
                                href={`/leads/${lead.id}`}
                                className="font-medium text-ink hover:text-action hover:underline"
                              >
                                {lead.nome}
                              </Link>
                              <div className="text-xs text-ink-muted">{lead.telefone}</div>
                            </div>
                            <ContatoBotoes telefone={lead.telefone} compacto />
                          </div>
                        </td>
                        <td className="px-5 py-3 text-ink-muted">{lead.origem}</td>
                        <td className="hidden px-5 py-3 text-ink-muted md:table-cell">{lead.interesse}</td>
                        <td className="px-5 py-3">
                          <StatusPill status={lead.status} />
                        </td>
                        <td className="hidden px-5 py-3 text-ink-faint sm:table-cell">
                          {timeAgo(lead.criadoEm)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <Paginacao filtro={filtro} {...pag} />
        </Card>
      </>
    );
  }

  // Admin / gestor — visão completa com fila e botão de cadastrar
  const proximoPlantao = (equipeId: string) =>
    getProximoPlantao(dados, equipeId);

  const getCorretorInfo = (id: string | null) =>
    id ? dados.corretores.find((c) => c.id === id) ?? null : null;

  // Corretores ativos da equipe, para o modal de atribuição (em plantão primeiro)
  const corretoresDaEquipe = (equipeId: string) =>
    dados.corretores
      .filter((c) => c.equipeId === equipeId && c.ativo)
      .sort(
        (a, b) =>
          Number(b.emPlantao) - Number(a.emPlantao) ||
          a.nome.localeCompare(b.nome, "pt-BR")
      )
      .map((c) => ({ id: c.id, nome: c.nome, emPlantao: c.emPlantao }));

  // Mesma regra de distribuir_fila_equipe: sem corretor e ainda em aberto.
  // Só esses leads aparecem na fila e podem ser atribuídos manualmente.
  const estaNaFila = (l: (typeof leadsVisiveis)[number]) =>
    l.corretorId === null && !leadEncerrado(l.status);
  const naFila = leadsVisiveis.filter(estaNaFila);
  const distribuidos = leadsVisiveis.filter((l) => l.corretorId !== null);

  return (
    <>
      <PageHeader
        eyebrow="Captação"
        title="Leads"
        description="Cada lead cadastrado aqui ou recebido da Meta entra na fila da equipe e vai para o próximo corretor de plantão."
        action={
          <NovoLeadModal equipes={equipesVisiveis} corretores={corretoresParaModal} />
        }
      />

      {/* Fila de distribuição por equipe */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {equipesVisiveis.map((eq) => {
          const fila = naFila.filter((l) => l.equipeId === eq.id);
          const proximo = proximoPlantao(eq.id);
          return (
            <Card key={eq.id}>
              <CardHeader
                title={`Fila: ${eq.nome}`}
                subtitle={`${fila.length} ${fila.length === 1 ? "lead aguardando" : "leads aguardando"} distribuição`}
                action={
                  <div className="flex items-start gap-2">
                    {fila.length > 0 && <DistribuirFilaButton equipeId={eq.id} />}
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
                      style={{ backgroundColor: `${eq.cor}1A`, color: eq.cor }}
                    >
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: eq.cor }} />
                      {fila.length}
                    </span>
                  </div>
                }
              />
              {proximo && fila.length > 0 && (
                <div className="mx-5 mt-4 flex items-center gap-3 rounded-xl border border-gold/30 bg-gold/10 px-3 py-2.5">
                  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-gold" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                  <span className="text-xs text-ink-muted">
                    Próximo de plantão:{" "}
                    <span className="font-semibold text-gold-soft">{proximo.nome}</span>
                  </span>
                </div>
              )}
              <div className="space-y-2 p-5">
                {fila.length === 0 && (
                  <div className="rounded-xl border border-dashed border-base-border py-8 text-center text-sm text-ink-faint">
                    Sem leads na fila. Cadastre um lead para esta equipe.
                  </div>
                )}
                {fila.map((lead) => (
                  <div
                    key={lead.id}
                    className="flex items-center gap-3 rounded-xl border border-base-border bg-base-raised/40 px-3 py-3"
                  >
                    <Avatar
                      iniciais={lead.nome.split(" ").map((n) => n[0]).slice(0, 2).join("")}
                      cor={eq.cor}
                    />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/leads/${lead.id}`}
                        className="block truncate text-sm font-medium text-ink hover:text-action hover:underline"
                      >
                        {lead.nome}
                      </Link>
                      <div className="truncate text-xs text-ink-muted">
                        {lead.interesse} • {lead.origem}
                      </div>
                    </div>
                    <div className="hidden text-right text-xs text-ink-faint sm:block">
                      {timeAgo(lead.criadoEm)}
                    </div>
                    <span className="hidden whitespace-nowrap rounded-full bg-warn/15 px-2.5 py-1 text-[11px] font-medium text-warn sm:inline">
                      Na fila
                    </span>
                    <AtribuirLeadModal
                      leadId={lead.id}
                      leadNome={lead.nome}
                      corretores={corretoresDaEquipe(eq.id)}
                    />
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Tabela completa */}
      <Card className="mt-6">
        <CardHeader
          title="Todos os leads"
          subtitle={`${resumo(leadsVisiveis.length)} • ${distribuidos.length} distribuídos`}
        />
        <FiltrosLeads
          filtro={filtro}
          equipes={equipesVisiveis.map((e) => ({ id: e.id, nome: e.nome }))}
          corretores={dados.corretores
            .map((c) => ({ id: c.id, nome: c.nome }))
            .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))}
        />
        <div className="overflow-x-auto">
          {pag.total === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-ink-faint">
              {vazio("Nenhum lead cadastrado ainda.")}
            </div>
          ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-base-border text-left text-xs uppercase tracking-wider text-ink-faint">
                <th className="px-5 py-3 font-medium">Lead</th>
                <th className="px-5 py-3 font-medium">Origem</th>
                <th className="hidden px-5 py-3 font-medium md:table-cell">Equipe</th>
                <th className="hidden px-5 py-3 font-medium md:table-cell">Corretor</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="hidden px-5 py-3 font-medium sm:table-cell">Entrada</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-base-border">
              {pag.itens.map((lead) => {
                const corretor = getCorretorInfo(lead.corretorId);
                const equipe = getEquipeInfo(lead.equipeId);
                return (
                  <tr key={lead.id} className="hover:bg-base-raised/40">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/leads/${lead.id}`}
                            className="font-medium text-ink hover:text-action hover:underline"
                          >
                            {lead.nome}
                          </Link>
                          <div className="text-xs text-ink-muted">{lead.telefone}</div>
                        </div>
                        <ContatoBotoes telefone={lead.telefone} compacto />
                      </div>
                    </td>
                    <td className="px-5 py-3 text-ink-muted">{lead.origem}</td>
                    <td className="hidden px-5 py-3 md:table-cell">
                      <span className="inline-flex items-center gap-1.5 text-ink-muted">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: equipe?.cor }} />
                        {equipe?.nome ?? "Sem equipe"}
                      </span>
                    </td>
                    <td className="hidden px-5 py-3 text-ink-muted md:table-cell">
                      {estaNaFila(lead)
                        ? <span className="text-warn">Na fila</span>
                        : lead.corretorId !== null && corretor
                          ? corretor.nome
                          : <span className="text-ink-faint">
                              {lead.corretorId === null ? "Sem corretor" : "Corretor inativo"}
                            </span>
                      }
                    </td>
                    <td className="px-5 py-3">
                      <StatusPill status={lead.status} />
                    </td>
                    <td className="hidden px-5 py-3 text-ink-faint sm:table-cell">
                      {timeAgo(lead.criadoEm)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          )}
        </div>
        <Paginacao filtro={filtro} {...pag} />
      </Card>
    </>
  );
}
