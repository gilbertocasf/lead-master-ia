-- =====================================================================
-- Migration 014 — Etapa "Venda Concluída"
-- =====================================================================
--
-- O que faz:
--   1. Acrescenta a etapa venda_concluida ao tipo lead_status, entre
--      fechado e perdido.
--   2. Acrescenta vendas.concluida_em. Só as vendas com essa data entram
--      no ranking e no VGV.
--   3. Vendas que já não têm lead (lançadas fora do funil ou de leads
--      excluídos) continuam contando: recebem concluida_em.
--   4. Gatilho em leads: quando o lead entra em venda_concluida, a venda
--      dele ganha concluida_em; quando sai dessa etapa, perde.
--
-- Quem leva o lead para venda_concluida é o gestor (ou o administrador),
-- depois do checklist completo; essa regra fica na API
-- (app/api/leads/[id]/status/route.ts).
--
-- IDEMPOTÊNCIA: pode rodar de novo sem efeito colateral.
-- =====================================================================

ALTER TYPE lead_status ADD VALUE IF NOT EXISTS 'venda_concluida' BEFORE 'perdido';

ALTER TABLE vendas ADD COLUMN IF NOT EXISTS concluida_em TIMESTAMPTZ;

COMMENT ON COLUMN vendas.concluida_em
  IS 'Quando o gestor concluiu a venda (lead em venda_concluida). Só vendas com esta data contam no ranking e no VGV.';

UPDATE vendas
SET concluida_em = COALESCE(created_at, now())
WHERE lead_id IS NULL
  AND concluida_em IS NULL;

CREATE OR REPLACE FUNCTION sincronizar_venda_concluida()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NEW.status::TEXT = 'venda_concluida' AND OLD.status::TEXT IS DISTINCT FROM 'venda_concluida' THEN
    UPDATE vendas SET concluida_em = now()
    WHERE lead_id = NEW.id AND concluida_em IS NULL;
  ELSIF OLD.status::TEXT = 'venda_concluida' AND NEW.status::TEXT IS DISTINCT FROM 'venda_concluida' THEN
    UPDATE vendas SET concluida_em = NULL
    WHERE lead_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION sincronizar_venda_concluida() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_leads_venda_concluida ON leads;
CREATE TRIGGER trg_leads_venda_concluida
  AFTER UPDATE OF status ON leads
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION sincronizar_venda_concluida();

-- Conferência (rodar depois):
-- SELECT enum_range(NULL::lead_status);
-- SELECT count(*) FILTER (WHERE concluida_em IS NOT NULL) AS concluidas,
--        count(*) AS total
-- FROM vendas;
