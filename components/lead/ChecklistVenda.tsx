"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { EstadoEtapa } from "@/lib/checklist";
import type { LeadStatus } from "@/lib/types";

const MENSAGENS: Record<string, string> = {
  fora_de_ordem: "Marque as etapas na ordem: conclua a anterior primeiro.",
  desmarcar_fora_de_ordem: "Desmarque primeiro as etapas que vêm depois.",
  sem_permissao: "Você não pode alterar o checklist deste lead.",
  nao_autenticado: "Sua sessão expirou. Entre novamente.",
  erro_rede: "Sem conexão com o servidor. Confira a internet e tente de novo.",
  venda_concluida_travada: "Venda concluída: o checklist está travado. O gestor pode voltar o lead para Fechado.",
  so_gestor_conclui: "Só o gestor pode concluir a venda.",
  precisa_estar_fechado: "O lead precisa estar em Fechado antes de concluir a venda.",
  venda_nao_registrada: "Registre o valor da venda antes de concluir.",
  checklist_incompleto: "Marque todas as etapas do checklist antes de concluir.",
  migration_pendente: "A etapa Venda Concluída ainda não foi liberada no banco de dados.",
};

const mensagem = (codigo: unknown) =>
  (typeof codigo === "string" && MENSAGENS[codigo]) || "Não foi possível salvar. Tente novamente.";

function quandoCurto(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

/**
 * Checklist da venda: etapas marcadas na ordem. Só a próxima etapa pode ser
 * marcada e só a última marcada pode ser desmarcada (o servidor confere).
 *
 * O checkbox muda na hora do clique; a gravação vai para o servidor em
 * segundo plano, uma de cada vez e na ordem dos cliques. Se o servidor
 * recusar, a etapa volta ao que era e aparece o aviso. Quando a fila
 * esvazia, a página é atualizada para a linha do tempo mostrar as etapas.
 */
export function ChecklistVenda({
  leadId,
  etapas: etapasServidor,
  podeMarcar: podeMarcarProp,
  autorAtual,
  status,
  podeConcluir = false,
  temVenda = false,
}: {
  leadId: string;
  etapas: EstadoEtapa[];
  podeMarcar: boolean;
  /** Nome de quem está usando, para mostrar na hora embaixo da etapa marcada */
  autorAtual?: string | null;
  /** Etapa do lead no pipeline */
  status: LeadStatus;
  /** Gestor ou administrador: confirma e leva o lead para Venda Concluída */
  podeConcluir?: boolean;
  /** Já existe venda registrada (valor) para este lead */
  temVenda?: boolean;
}) {
  const router = useRouter();
  const [etapas, setEtapas] = useState<EstadoEtapa[]>(etapasServidor);
  const [gravando, setGravando] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  // Fila de gravações: uma de cada vez, na ordem dos cliques
  const fila = useRef<Promise<void>>(Promise.resolve());
  const pendentes = useRef(0);
  const [concluindo, setConcluindo] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const concluida = status === "venda_concluida";
  // Venda concluída: o checklist fica travado para todos
  const podeMarcar = podeMarcarProp && !concluida;

  // Quando chega um estado novo do servidor, ele só substitui o da tela se
  // não houver gravação pendente; assim um clique feito durante a
  // atualização não "desmarca sozinho" por um instante.
  const assinaturaServidor = etapasServidor.map((e) => `${e.id}:${e.marcado ? 1 : 0}`).join("|");
  const [assinaturaVista, setAssinaturaVista] = useState(assinaturaServidor);
  if (assinaturaServidor !== assinaturaVista) {
    setAssinaturaVista(assinaturaServidor);
    if (gravando === 0) setEtapas(etapasServidor);
  }

  const feitas = etapas.filter((e) => e.marcado).length;
  const proxima = etapas.findIndex((e) => !e.marcado);
  const ultimaMarcada = proxima === -1 ? etapas.length - 1 : proxima - 1;

  function alternar(etapa: EstadoEtapa) {
    setErro(null);
    const anterior = etapa;
    const marcar = !etapa.marcado;
    const nova: EstadoEtapa = {
      ...etapa,
      marcado: marcar,
      quando: marcar ? new Date().toISOString() : null,
      autor: marcar ? autorAtual ?? null : null,
    };
    // Muda na tela na hora
    setEtapas((atual) => atual.map((e) => (e.id === etapa.id ? nova : e)));

    pendentes.current += 1;
    setGravando(pendentes.current);
    fila.current = fila.current.then(async () => {
      let ok = false;
      try {
        const res = await fetch(`/api/leads/${leadId}/checklist`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ etapa: etapa.id, marcado: marcar }),
        });
        if (res.ok) {
          ok = true;
        } else {
          const r = await res.json().catch(() => ({}));
          // Já estava como a pessoa queria (outra pessoa marcou antes): fica como está
          if (r.erro === "ja_marcada" || r.erro === "ja_desmarcada") ok = true;
          else setErro(mensagem(r.erro));
        }
      } catch {
        setErro(mensagem("erro_rede"));
      }
      // Recusado: a etapa volta ao que era
      if (!ok) setEtapas((atual) => atual.map((e) => (e.id === anterior.id ? anterior : e)));

      pendentes.current -= 1;
      setGravando(pendentes.current);
      // Terminou a fila: atualiza a linha do tempo sem travar o checklist
      if (pendentes.current === 0) router.refresh();
    });
  }

  async function concluirVenda() {
    setErro(null);
    setConcluindo(true);
    // Espera o checklist terminar de gravar antes de concluir
    await fila.current;
    let ok = false;
    try {
      const res = await fetch(`/api/leads/${leadId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status_novo: "venda_concluida" }),
      });
      if (res.ok) ok = true;
      else {
        const r = await res.json().catch(() => ({}));
        setErro(mensagem(r.erro));
      }
    } catch {
      setErro(mensagem("erro_rede"));
    }
    setConcluindo(false);
    setConfirmar(false);
    if (ok) router.refresh();
  }

  const tudoMarcado = proxima === -1;

  return (
    <div className="p-5">
      <div className="mb-4">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-ink-muted">Progresso</span>
          <span className="tnum font-semibold text-ink">
            {gravando > 0 && <span className="mr-2 font-normal text-ink-faint">salvando…</span>}
            {feitas} de {etapas.length}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-base-raised">
          <div
            className="h-full rounded-full bg-win transition-all"
            style={{ width: `${(feitas / etapas.length) * 100}%` }}
          />
        </div>
      </div>

      {erro && (
        <div className="mb-3 rounded-xl border border-loss/30 bg-loss/10 px-3 py-2 text-xs text-loss">{erro}</div>
      )}

      <ol className="space-y-1">
        {etapas.map((etapa, i) => {
          // Só a próxima pode ser marcada e só a última marcada pode ser desmarcada
          const liberada = podeMarcar && (i === proxima || i === ultimaMarcada);
          return (
            <li key={etapa.id}>
              <label
                className={`flex items-start gap-3 rounded-xl px-2 py-2 ${
                  liberada ? "cursor-pointer hover:bg-base-raised/50" : "cursor-default"
                }`}
              >
                <input
                  type="checkbox"
                  checked={etapa.marcado}
                  onChange={() => alternar(etapa)}
                  disabled={!liberada}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-win disabled:opacity-60"
                  aria-label={`${i + 1}. ${etapa.rotulo}`}
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-sm ${
                      etapa.marcado ? "font-medium text-ink" : i === proxima ? "text-ink" : "text-ink-muted"
                    }`}
                  >
                    <span className="tnum text-ink-faint">{i + 1}.</span> {etapa.rotulo}
                  </span>
                  {etapa.marcado && etapa.quando && (
                    <span className="block text-[11px] text-ink-faint">
                      {quandoCurto(etapa.quando)}
                      {etapa.autor ? ` · ${etapa.autor}` : ""}
                    </span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ol>

      {podeMarcar && !tudoMarcado && (
        <p className="mt-3 text-[11px] text-ink-faint">
          Marque na ordem. Errou? Desmarque a última etapa marcada.
        </p>
      )}

      {concluida ? (
        <p className="mt-3 rounded-xl border border-[#14B8A6]/40 bg-[#14B8A6]/10 px-3 py-2 text-xs font-medium text-[#2DD4BF]">
          Venda concluída pelo gestor. O valor já conta no ranking VGV.
        </p>
      ) : tudoMarcado ? (
        <div className="mt-3 space-y-2 rounded-xl bg-win/10 px-3 py-2 text-xs">
          <p className="font-medium text-win">Todas as etapas concluídas.</p>
          {status !== "fechado" ? (
            <p className="text-ink-muted">Para concluir a venda, o lead precisa estar em Fechado.</p>
          ) : !podeConcluir ? (
            <p className="text-ink-muted">Agora o gestor confere e conclui a venda.</p>
          ) : !temVenda ? (
            <p className="text-ink-muted">Registre o valor da venda (cartão Venda) para poder concluir.</p>
          ) : confirmar ? (
            <div>
              <p className="text-ink">Confere se está tudo certo com esta venda? O valor entra no ranking VGV.</p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={concluirVenda}
                  disabled={concluindo || gravando > 0}
                  className="rounded-lg bg-[#14B8A6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#14B8A6]/90 disabled:opacity-50"
                >
                  {concluindo ? "Concluindo…" : "Sim, concluir venda"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmar(false)}
                  disabled={concluindo}
                  className="rounded-lg px-3 py-1.5 text-xs text-ink-muted hover:text-ink"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmar(true)}
              className="rounded-lg bg-[#14B8A6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#14B8A6]/90"
            >
              Concluir venda
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
