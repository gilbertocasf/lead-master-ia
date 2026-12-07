import { Lead } from "@/lib/types";
import { RelogioSemContato } from "@/components/pipeline/RelogioSemContato";

/**
 * "Sem contato há …" — só para lead novo, que ainda espera o primeiro contato.
 * Conta a partir da entrega ao corretor (ou da entrada, se ainda não foi distribuído).
 */
export function PipelineSlaBadge({ lead }: { lead: Lead }) {
  if (lead.status !== "novo") return null;

  const inicio = Date.parse(lead.distribuidoEm ?? lead.criadoEm);
  if (Number.isNaN(inicio)) return null;

  // Server Component: Date.now() roda uma vez por requisição; o relógio segue no navegador.
  // eslint-disable-next-line react-hooks/purity
  const segundos = Math.max(0, Math.floor((Date.now() - inicio) / 1000));

  return <RelogioSemContato segundosIniciais={segundos} />;
}
