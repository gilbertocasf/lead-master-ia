import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardHeader } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { KpiCard } from "@/components/ui/KpiCard";
import { fetchTudoEscopado, getRanking } from "@/lib/supabase-queries";
import { formatBRL, formatBRLCompact } from "@/lib/format";
import { RankingItem } from "@/lib/types";
import {
  converter,
  dataDaVenda,
  ehFuturo,
  lerPeriodo,
  noPeriodo,
  ROTULO_TIPO,
  rotuloPeriodo,
  temAnterior,
  urlRanking,
  vendaNoPeriodo,
  vizinho,
  type PeriodoRanking,
  type TipoPeriodo,
} from "@/lib/periodo-ranking";

export const metadata = { title: "Ranking VGV" };

const TIPOS: TipoPeriodo[] = ["mes", "trimestre", "ano"];

function Aviso({ titulo, texto, alerta = false }: { titulo: string; texto: string; alerta?: boolean }) {
  return (
    <div
      className={`rounded-2xl border px-5 py-4 ${
        alerta ? "border-warn/30 bg-warn/10" : "border-base-border bg-base-surface"
      }`}
    >
      <p className={`text-sm font-semibold ${alerta ? "text-warn" : "text-ink-muted"}`}>{titulo}</p>
      <p className="mt-1 text-xs text-ink-muted">{texto}</p>
    </div>
  );
}

// Abas Mensal / Trimestral / Anual e as setas para o período anterior e o seguinte
function SeletorPeriodo({ periodo, equipe }: { periodo: PeriodoRanking; equipe?: string | null }) {
  const anterior = vizinho(periodo, -1);
  const seguinte = vizinho(periodo, 1);
  const podeVoltar = temAnterior(periodo);
  const podeAvancar = !ehFuturo(seguinte);
  const seta =
    "flex h-8 w-8 items-center justify-center rounded-lg border border-base-border bg-base-surface text-ink-muted";
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <div className="flex gap-1 rounded-xl border border-base-border bg-base-surface p-1 text-sm">
        {TIPOS.map((tipo) => (
          <Link
            key={tipo}
            href={urlRanking(converter(periodo, tipo), equipe)}
            className={`rounded-lg px-3 py-1.5 font-medium ${
              periodo.tipo === tipo ? "bg-gold/20 text-gold-soft" : "text-ink-muted hover:text-ink"
            }`}
          >
            {ROTULO_TIPO[tipo]}
          </Link>
        ))}
      </div>
      <div className="flex items-center gap-2">
        {podeVoltar ? (
          <Link href={urlRanking(anterior, equipe)} className={`${seta} hover:text-ink`} aria-label="Período anterior">
            ‹
          </Link>
        ) : (
          <span className={`${seta} opacity-40`}>‹</span>
        )}
        <span className="min-w-[12rem] text-center text-sm font-semibold text-ink">
          {(() => {
            const r = rotuloPeriodo(periodo);
            return r.charAt(0).toUpperCase() + r.slice(1);
          })()}
        </span>
        {podeAvancar ? (
          <Link href={urlRanking(seguinte, equipe)} className={`${seta} hover:text-ink`} aria-label="Período seguinte">
            ›
          </Link>
        ) : (
          <span className={`${seta} opacity-40`}>›</span>
        )}
      </div>
    </div>
  );
}

function dataCurta(aaaammdd: string): string {
  const [a, m, d] = aaaammdd.split("-");
  return a && m && d ? `${d}/${m}/${a}` : "—";
}

export default async function RankingPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await props.searchParams;
  const { dados, usuario, semEquipe, semCorretorVinculado } = await fetchTudoEscopado();
  const periodo = lerPeriodo(searchParams);

  // Só corretor, gestor e administrador veem o ranking
  if (usuario?.role === "captador") {
    return (
      <>
        <PageHeader eyebrow="Reconhecimento" title="Ranking VGV" description="Classificação por valor de vendas concluídas." />
        <Aviso titulo="Sem acesso" texto="O Ranking VGV é visto por corretores, gestores e administradores." />
      </>
    );
  }

  if (semEquipe || semCorretorVinculado) {
    return (
      <>
        <PageHeader eyebrow="Reconhecimento" title="Ranking VGV" description="Classificação por valor de vendas concluídas." />
        <Aviso
          alerta
          titulo={semEquipe ? "Conta sem equipe vinculada" : "Usuário não vinculado"}
          texto="Seu acesso ainda não foi configurado. Solicite ajuste ao administrador."
        />
      </>
    );
  }

  const vendasDoPeriodo = dados.vendas.filter((v) => vendaNoPeriodo(v, periodo));
  const dadosDoPeriodo = { ...dados, vendas: vendasDoPeriodo };
  const nomePeriodo = rotuloPeriodo(periodo);
  const fraseNoPeriodo = noPeriodo(periodo);

  // ── Corretor: só os números dele (os dados já chegam filtrados para ele) ──
  if (usuario?.role === "corretor") {
    const meu = getRanking(dadosDoPeriodo)[0];
    const vgv = meu?.vgvTotal ?? 0;
    const qtd = meu?.qtdVendas ?? 0;
    const minhas = [...vendasDoPeriodo].sort((a, b) => dataDaVenda(b).localeCompare(dataDaVenda(a)));
    const nomeLead = (leadId: string) => dados.pistas.find((l) => l.id === leadId)?.nome ?? "Lead";

    return (
      <>
        <PageHeader
          eyebrow="Reconhecimento"
          title="Meu VGV"
          description="Seu resultado em vendas concluídas pelo gestor. Você vê só os seus números."
        />
        <SeletorPeriodo periodo={periodo} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <KpiCard label="VGV no período" value={formatBRLCompact(vgv)} hint={nomePeriodo} accent />
          <KpiCard label="Vendas concluídas" value={String(qtd)} hint={nomePeriodo} />
          <KpiCard label="Ticket médio" value={qtd ? formatBRLCompact(vgv / qtd) : "—"} hint="valor médio por venda" />
        </div>

        <Card className="mt-6">
          <CardHeader
            title="Suas vendas concluídas"
            subtitle={fraseNoPeriodo.charAt(0).toUpperCase() + fraseNoPeriodo.slice(1)}
          />
          {minhas.length === 0 ? (
            <div className="px-5 py-6 text-sm text-ink-faint">Nenhuma venda concluída neste período.</div>
          ) : (
            <ul className="divide-y divide-base-border">
              {minhas.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    {v.leadId ? (
                      <Link href={`/leads/${v.leadId}`} className="font-medium text-ink hover:text-action hover:underline">
                        {nomeLead(v.leadId)}
                      </Link>
                    ) : (
                      <span className="font-medium text-ink">Venda sem lead</span>
                    )}
                    <div className="text-xs text-ink-faint">Concluída em {dataCurta(dataDaVenda(v))}</div>
                  </div>
                  <span className="tnum shrink-0 font-semibold text-gold-soft">{formatBRL(v.vgv)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </>
    );
  }

  // ── Gestor (só a equipe dele) e administrador (geral ou por equipe) ──
  const isGestorEscopado = usuario?.role === "gestor" && dados.equipes.length === 1;

  const equipeAtiva = isGestorEscopado
    ? dados.equipes[0]
    : (dados.equipes.find((e) => e.id === searchParams.equipe) ?? null);

  const ranking = getRanking(dadosDoPeriodo, equipeAtiva?.id);
  const [primeiro, segundo, terceiro] = ranking;
  const equipeNaUrl = isGestorEscopado ? null : equipeAtiva?.id;

  return (
    <>
      <PageHeader
        eyebrow="Reconhecimento"
        title="Ranking VGV"
        description={
          isGestorEscopado
            ? `Equipe ${equipeAtiva?.nome}: vendas concluídas pelo gestor. Locações não entram no ranking.`
            : "Classificação por valor de vendas concluídas pelo gestor. Locações não entram no ranking."
        }
        action={
          <div className="flex flex-wrap gap-1 rounded-xl border border-base-border bg-base-surface p-1 text-sm">
            {!isGestorEscopado && (
              <Link
                href={urlRanking(periodo)}
                className={`rounded-lg px-3 py-1.5 font-medium ${!equipeAtiva ? "bg-action text-white" : "text-ink-muted hover:text-ink"}`}
              >
                Geral
              </Link>
            )}
            {dados.equipes.map((eq) => (
              <Link
                key={eq.id}
                href={urlRanking(periodo, isGestorEscopado ? null : eq.id)}
                className={`rounded-lg px-3 py-1.5 font-medium ${
                  isGestorEscopado || equipeAtiva?.id === eq.id
                    ? "bg-action text-white"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {eq.nome}
              </Link>
            ))}
          </div>
        }
      />

      <SeletorPeriodo periodo={periodo} equipe={equipeNaUrl} />

      {ranking.length === 0 && (
        <div className="rounded-2xl border border-base-border bg-base-surface px-5 py-4 text-sm text-ink-muted">
          Nenhuma venda concluída {fraseNoPeriodo}
          {equipeAtiva ? ` (${equipeAtiva.nome})` : ""}. Use as setas para ver outros períodos.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {segundo && <PodiumCard item={segundo} place="2º" />}
        {primeiro && <PodiumCard item={primeiro} place="1º" champion />}
        {terceiro && <PodiumCard item={terceiro} place="3º" />}
      </div>

      {ranking.length > 0 && (
      <Card className="mt-6">
        <CardHeader
          title="Classificação completa"
          subtitle={`${ranking.length} ${ranking.length === 1 ? "corretor" : "corretores"} com vendas concluídas ${fraseNoPeriodo}`}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-base-border text-left text-xs uppercase tracking-wider text-ink-faint">
                <th className="px-5 py-3 font-medium">#</th>
                <th className="px-5 py-3 font-medium">Corretor</th>
                <th className="hidden px-5 py-3 font-medium sm:table-cell">Equipe</th>
                <th className="px-5 py-3 text-right font-medium">VGV</th>
                <th className="hidden px-5 py-3 text-right font-medium md:table-cell">Vendas</th>
                <th className="hidden px-5 py-3 text-right font-medium lg:table-cell">Ticket médio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-base-border">
              {ranking.map((r) => {
                const top3 = r.posicao <= 3;
                return (
                  <tr key={r.corretorId} className={top3 ? "bg-gold/5 hover:bg-gold/10" : "hover:bg-base-raised/40"}>
                    <td className="px-5 py-3">
                      <span className={`tnum font-display font-bold ${top3 ? "text-gold" : "text-ink-faint"}`}>
                        {r.posicao}º
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar iniciais={r.avatarIniciais} cor={top3 ? "#D4A636" : r.equipeCor} size={32} />
                        <span className="min-w-0 truncate font-medium text-ink">{r.nome}</span>
                      </div>
                    </td>
                    <td className="hidden px-5 py-3 sm:table-cell">
                      <span className="inline-flex items-center gap-1.5 text-ink-muted">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: r.equipeCor }} />
                        {r.equipeNome}
                      </span>
                    </td>
                    <td className={`tnum px-5 py-3 text-right font-semibold ${top3 ? "text-gold-soft" : "text-ink"}`}>
                      {formatBRL(r.vgvTotal)}
                    </td>
                    <td className="tnum hidden px-5 py-3 text-right text-ink-muted md:table-cell">{r.qtdVendas}</td>
                    <td className="tnum hidden px-5 py-3 text-right text-ink-muted lg:table-cell">{formatBRLCompact(r.ticketMedio)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      )}
    </>
  );
}

function PodiumCard({
  item,
  place,
  champion = false,
}: {
  item: RankingItem;
  place: string;
  champion?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center rounded-2xl border p-6 text-center ${
        champion
          ? "order-first border-gold/50 bg-gradient-to-b from-gold/15 to-transparent shadow-gold sm:order-none sm:-mt-3"
          : "border-base-border bg-base-surface shadow-card"
      }`}
    >
      <div className={`font-display text-3xl font-bold ${champion ? "text-gold" : "text-ink-muted"}`}>{place}</div>
      <div className="my-3">
        <Avatar iniciais={item.avatarIniciais} cor={champion ? "#D4A636" : item.equipeCor} size={champion ? 64 : 52} />
      </div>
      <div className={`font-medium ${champion ? "text-gold-soft" : "text-ink"}`}>{item.nome}</div>
      <div className="mb-3 flex items-center gap-1.5 text-xs text-ink-muted">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.equipeCor }} />
        {item.equipeNome}
      </div>
      <div className="tnum font-display text-2xl font-bold tracking-tight text-gold-soft">{formatBRLCompact(item.vgvTotal)}</div>
      <div className="text-xs text-ink-faint">
        {item.qtdVendas} {item.qtdVendas === 1 ? "venda concluída" : "vendas concluídas"}
      </div>
    </div>
  );
}
