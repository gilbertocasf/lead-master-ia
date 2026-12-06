-- =====================================================================
-- 012 — Anotações no lead, registro de venda e ajustes de segurança
-- =====================================================================
-- O que faz:
--   ✔ historico_leads.tipo_evento passa a aceitar 'anotacao' e
--     'venda_registrada' (todos os valores anteriores continuam aceitos)
--   ✔ vendas ganha as colunas imovel (texto livre) e usuario_id (quem
--     registrou a venda)
--   ✔ Tira de anon e PUBLIC o EXECUTE das quatro funções auxiliares do
--     RLS (current_imobiliaria_id, current_user_role, current_usuario_id,
--     current_equipe_id). Usuário logado (authenticated) e service_role
--     continuam podendo executar; as políticas de RLS seguem iguais.
--   ✔ Remove o índice duplicado idx_historico_lead (igual a
--     idx_historico_leads_lead_id, criado na 001)
--
-- Segura para reaplicar. Não apaga nem altera dados.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- A. Tipos de evento do histórico
-- ---------------------------------------------------------------------
ALTER TABLE historico_leads DROP CONSTRAINT IF EXISTS historico_leads_tipo_evento_check;

ALTER TABLE historico_leads
  ADD CONSTRAINT historico_leads_tipo_evento_check
  CHECK (tipo_evento IN (
    'lead_criado',
    'lead_roteado',
    'lead_distribuido',
    'distribuicao_falhou',
    'status_alterado',
    'lead_redistribuido',
    'lead_reentrada',
    'anotacao',          -- novo: anotação escrita por um usuário
    'venda_registrada'   -- novo: venda lançada ao fechar o lead
  ));

COMMENT ON COLUMN historico_leads.tipo_evento
  IS 'Tipo do evento. Valores: lead_criado, lead_roteado, lead_distribuido, distribuicao_falhou, status_alterado, lead_redistribuido, lead_reentrada, anotacao, venda_registrada.';


-- ---------------------------------------------------------------------
-- B. Vendas: imóvel e quem registrou
-- ---------------------------------------------------------------------
ALTER TABLE vendas ADD COLUMN IF NOT EXISTS imovel TEXT;
ALTER TABLE vendas ADD COLUMN IF NOT EXISTS usuario_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_vendas_usuario') THEN
    ALTER TABLE vendas
      ADD CONSTRAINT fk_vendas_usuario
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_vendas_lead ON vendas (lead_id);

COMMENT ON COLUMN vendas.imovel     IS 'Descrição livre do imóvel vendido (ex.: "Apto 2 quartos, Setor Bueno").';
COMMENT ON COLUMN vendas.usuario_id IS 'Usuário que registrou a venda no sistema.';


-- ---------------------------------------------------------------------
-- C. Funções auxiliares do RLS: só usuário logado e service_role
-- ---------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION current_imobiliaria_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION current_user_role()      FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION current_usuario_id()     FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION current_equipe_id()      FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION current_imobiliaria_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION current_user_role()      TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION current_usuario_id()     TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION current_equipe_id()      TO authenticated, service_role;


-- ---------------------------------------------------------------------
-- D. Índice duplicado
-- ---------------------------------------------------------------------
DROP INDEX IF EXISTS idx_historico_lead;

COMMIT;


-- =====================================================================
-- VERIFICAÇÃO (rodar depois, separadamente)
-- =====================================================================
-- Esperado: false, true
-- SELECT has_function_privilege('anon',          'current_user_role()', 'execute'),
--        has_function_privilege('authenticated', 'current_user_role()', 'execute');
--
-- Esperado: imovel e usuario_id
-- SELECT column_name FROM information_schema.columns
-- WHERE table_name = 'vendas' AND column_name IN ('imovel', 'usuario_id');
-- =====================================================================
