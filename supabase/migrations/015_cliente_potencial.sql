-- =====================================================================
-- Migration 015 — Etapa "Cliente em Potencial"
-- =====================================================================
--
-- Acrescenta a etapa potencial ao tipo lead_status, entre visita
-- ("Cliente em Atendimento" na tela) e proposta ("Cliente Aprovado").
-- Os nomes internos visita e proposta não mudam; só os nomes da tela.
--
-- IDEMPOTÊNCIA: pode rodar de novo sem efeito colateral.
-- =====================================================================

ALTER TYPE lead_status ADD VALUE IF NOT EXISTS 'potencial' BEFORE 'proposta';

-- Conferência (rodar depois):
-- SELECT enum_range(NULL::lead_status);
