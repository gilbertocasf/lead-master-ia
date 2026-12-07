// Checklist da venda na página do lead: etapas depois do fechamento, marcadas
// nesta ordem. Não tem tabela própria: cada marcação é um registro em
// historico_leads (tipo "anotacao" com dados.checklist = true), e o estado
// atual de cada etapa é o registro mais recente dela. Assim aparece na linha
// do tempo com quem marcou e quando, sem precisar de migration.

export const ETAPAS_CHECKLIST = [
  { id: "avaliacao", rotulo: "Avaliação" },
  { id: "conformidade", rotulo: "Conformidade" },
  { id: "assinatura_contrato", rotulo: "Assinatura do Contrato" },
  { id: "prefeitura_cartorio", rotulo: "Prefeitura / Cartório" },
  { id: "comando_pagamento", rotulo: "Comando de Pagamento" },
  { id: "pagamento", rotulo: "Pagamento" },
  { id: "imovel_entregue", rotulo: "Imóvel Entregue" },
] as const;

export type EtapaChecklist = (typeof ETAPAS_CHECKLIST)[number]["id"];

export interface EstadoEtapa {
  id: EtapaChecklist;
  rotulo: string;
  marcado: boolean;
  /** Quando foi marcada (só se marcada) */
  quando: string | null;
  /** Quem marcou (só se marcada) */
  autor: string | null;
}

export interface EventoChecklist {
  dados: Record<string, unknown> | null;
  created_at: string;
}

export const ehEtapa = (v: unknown): v is EtapaChecklist =>
  typeof v === "string" && ETAPAS_CHECKLIST.some((e) => e.id === v);

export const rotuloEtapa = (id: unknown): string =>
  ETAPAS_CHECKLIST.find((e) => e.id === id)?.rotulo ?? String(id);

/** É um registro do checklist (e não uma anotação comum)? */
export const ehEventoChecklist = (dados: Record<string, unknown> | null | undefined): boolean =>
  dados?.checklist === true && ehEtapa(dados.etapa);

/**
 * Estado atual de cada etapa, a partir dos registros do histórico (em
 * qualquer ordem): vale o mais recente de cada etapa.
 */
export function estadoDoChecklist(eventos: EventoChecklist[]): EstadoEtapa[] {
  const ultimo = new Map<string, EventoChecklist>();
  for (const ev of eventos) {
    if (!ehEventoChecklist(ev.dados)) continue;
    const etapa = String(ev.dados!.etapa);
    const atual = ultimo.get(etapa);
    if (!atual || ev.created_at > atual.created_at) ultimo.set(etapa, ev);
  }
  return ETAPAS_CHECKLIST.map((e) => {
    const ev = ultimo.get(e.id);
    const marcado = ev?.dados?.marcado === true;
    const autor = ev?.dados?.autor_nome;
    return {
      id: e.id,
      rotulo: e.rotulo,
      marcado,
      quando: marcado && ev ? ev.created_at : null,
      autor: marcado && typeof autor === "string" && autor.trim() ? autor.trim() : null,
    };
  });
}

/**
 * Confere a ordem: só marca a próxima etapa (todas as anteriores marcadas) e
 * só desmarca a última marcada (nenhuma depois dela marcada).
 * Devolve o código de erro ou null se pode.
 */
export function conferirOrdem(
  estado: EstadoEtapa[],
  etapa: EtapaChecklist,
  marcar: boolean
): string | null {
  const i = estado.findIndex((e) => e.id === etapa);
  if (i < 0) return "etapa_invalida";
  if (marcar) {
    if (estado[i].marcado) return "ja_marcada";
    if (estado.slice(0, i).some((e) => !e.marcado)) return "fora_de_ordem";
  } else {
    if (!estado[i].marcado) return "ja_desmarcada";
    if (estado.slice(i + 1).some((e) => e.marcado)) return "desmarcar_fora_de_ordem";
  }
  return null;
}
