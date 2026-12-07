import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { Card } from "@/components/ui/Card";
import { carregarCalendario } from "@/lib/calendario-dados";
import { MES_RE, dataValida, diaDaSemana, diasNoMes, hojeBrasilia } from "@/lib/escala";
import { PainelDia } from "@/components/calendario/PainelDia";
import { MontarMesModal } from "@/components/calendario/MontarMesModal";

export const metadata = { title: "Calendário" };

const SEMANA_CURTA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function nomeDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  const t = new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function rotuloDoDia(data: string): string {
  const [a, m, d] = data.split("-").map(Number);
  const t = new Date(Date.UTC(a, m - 1, d)).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function mesVizinho(mes: string, passo: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + passo, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0];

export default async function CalendarioPage(props: {
  searchParams: Promise<{ mes?: string; dia?: string; equipe?: string }>;
}) {
  const sp = await props.searchParams;
  const hoje = hojeBrasilia();
  const mes = sp.mes && MES_RE.test(sp.mes) ? sp.mes : hoje.slice(0, 7);
  const dia =
    sp.dia && dataValida(sp.dia) && sp.dia.startsWith(mes)
      ? sp.dia
      : hoje.startsWith(mes)
        ? hoje
        : `${mes}-01`;

  const dados = await carregarCalendario(mes, sp.equipe);

  const cabecalho = (
    <PageHeader
      eyebrow="Plantões"
      title="Calendário"
      description="Quem está de plantão em cada dia. Clique num dia para ver quem está e quem não está de plantão."
      action={
        dados.podeEditar && dados.equipeId && !dados.migrationPendente ? (
          <MontarMesModal
            mes={mes}
            nomeMes={nomeDoMes(mes)}
            hoje={hoje}
            equipeId={dados.equipeId}
            corretores={dados.corretores}
            escala={dados.escala}
          />
        ) : undefined
      }
    />
  );

  if (dados.semAcesso || !dados.equipeId) {
    return (
      <>
        {cabecalho}
        <div className="rounded-2xl border border-warn/30 bg-warn/10 px-5 py-4 text-sm text-ink-muted">
          Sua conta ainda não está ligada a uma equipe. Peça ao administrador para ajustar o seu acesso.
        </div>
      </>
    );
  }

  const link = (params: { mes?: string; dia?: string; equipe?: string }) => {
    const q = new URLSearchParams({
      mes: params.mes ?? mes,
      equipe: params.equipe ?? dados.equipeId!,
    });
    if (params.dia) q.set("dia", params.dia);
    return `/calendario?${q.toString()}`;
  };

  const total = diasNoMes(mes);
  const vazias = diaDaSemana(`${mes}-01`);
  const nomes = new Map(dados.corretores.map((c) => [c.id, c.nome]));
  const ativos = new Set(dados.corretores.map((c) => c.id));
  const escaladosDe = (data: string) => (dados.escala[data] ?? []).filter((id) => ativos.has(id));

  const celulas: (string | null)[] = [
    ...Array.from({ length: vazias }, () => null),
    ...Array.from({ length: total }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (celulas.length % 7 !== 0) celulas.push(null);

  const escaladosDia = escaladosDe(dia);

  return (
    <>
      {cabecalho}

      {dados.migrationPendente && (
        <div className="mb-4 rounded-2xl border border-warn/30 bg-warn/10 px-5 py-4 text-sm text-ink-muted">
          O calendário ainda não foi ativado no banco de dados (migration 013). Até lá, a tela só mostra os corretores.
        </div>
      )}

      {dados.equipes.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {dados.equipes.map((e) => (
            <Link
              key={e.id}
              href={link({ equipe: e.id, dia })}
              className={`rounded-xl border px-3 py-1.5 text-sm transition-colors ${
                e.id === dados.equipeId
                  ? "border-action bg-action/15 font-semibold text-ink"
                  : "border-base-border bg-base-surface text-ink-muted hover:text-ink"
              }`}
            >
              {e.nome}
            </Link>
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-base-border px-4 py-3">
            <Link
              href={link({ mes: mesVizinho(mes, -1) })}
              className="rounded-lg px-2.5 py-1.5 text-ink-muted hover:bg-base-raised hover:text-ink"
              aria-label="Mês anterior"
            >
              ‹
            </Link>
            <div className="text-center">
              <div className="font-display text-base font-semibold text-ink">{nomeDoMes(mes)}</div>
              {!hoje.startsWith(mes) && (
                <Link href={link({ mes: hoje.slice(0, 7), dia: hoje })} className="text-xs text-action hover:underline">
                  Voltar para hoje
                </Link>
              )}
            </div>
            <Link
              href={link({ mes: mesVizinho(mes, 1) })}
              className="rounded-lg px-2.5 py-1.5 text-ink-muted hover:bg-base-raised hover:text-ink"
              aria-label="Próximo mês"
            >
              ›
            </Link>
          </div>

          <div className="grid grid-cols-7 border-b border-base-border bg-base-raised/40">
            {SEMANA_CURTA.map((s) => (
              <div key={s} className="py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                {s}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {celulas.map((data, i) => {
              if (!data) {
                return <div key={`v${i}`} className="min-h-[64px] border-b border-r border-base-border/60 bg-base/30 sm:min-h-[92px]" />;
              }
              const escalados = escaladosDe(data);
              const selecionado = data === dia;
              const ehHoje = data === hoje;
              const passado = data < hoje;
              return (
                <Link
                  key={data}
                  href={link({ dia: data })}
                  scroll={false}
                  aria-label={`${rotuloDoDia(data)}: ${escalados.length} de plantão`}
                  className={`group relative min-h-[64px] border-b border-r border-base-border/60 p-1.5 transition-colors sm:min-h-[92px] sm:p-2 ${
                    selecionado ? "bg-action/15 ring-2 ring-inset ring-action" : "hover:bg-base-raised"
                  } ${passado && !selecionado ? "opacity-55" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`tnum flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                        ehHoje ? "bg-action text-white" : "text-ink"
                      }`}
                    >
                      {Number(data.slice(8))}
                    </span>
                    {escalados.length > 0 && (
                      <span className="tnum rounded-full bg-win/15 px-1.5 text-[10px] font-semibold text-win sm:hidden">
                        {escalados.length}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 hidden space-y-0.5 sm:block">
                    {escalados.slice(0, 3).map((id) => (
                      <div key={id} className="truncate rounded bg-win/10 px-1.5 py-0.5 text-[11px] font-medium text-win">
                        {primeiroNome(nomes.get(id) ?? "?")}
                      </div>
                    ))}
                    {escalados.length > 3 && (
                      <div className="px-1.5 text-[10px] text-ink-muted">+{escalados.length - 3} mais</div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-[11px] text-ink-faint">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded bg-win/40" /> De plantão
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-action" /> Hoje
            </span>
            <span>Dia sem ninguém escalado: o plantão continua como estiver.</span>
          </div>
        </Card>

        <PainelDia
          key={`${dados.equipeId}-${dia}`}
          data={dia}
          rotulo={rotuloDoDia(dia)}
          hoje={hoje}
          podeEditar={dados.podeEditar && !dados.migrationPendente}
          equipeId={dados.equipeId}
          corretores={dados.corretores}
          escalados={escaladosDia}
          rolarAoAbrir={Boolean(sp.dia)}
        />
      </div>
    </>
  );
}
