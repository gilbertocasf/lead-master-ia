-- =====================================================================
-- Limpeza dos dados de teste da imobiliária BASILIO IMOVEIS (c425b09f)
-- =====================================================================
-- NÃO RODAR sem o OK do Gilberto. Apaga dados de forma definitiva.
--
-- O que sai (levantamento de 05/12/2026):
--   • 10 vendas de demonstração sem lead (R$ 10,86 mi no total), que hoje
--     aparecem no ranking e no "VGV fechado" com nomes de corretores reais
--   • 10 leads de teste (nome contém "teste"), entre eles o "Lead Teste Meta"
--     O histórico desses leads vai junto (ON DELETE CASCADE).
--
-- O que NÃO sai (decidir caso a caso):
--   • Leads de demonstração com nome de pessoa (André Fontes, Ricardo Maia,
--     Paula Andrade, Tatiane Reis, Vanessa Pires, Bruno Teixeira)
--   • Leads que podem ser reais (Patricia, Katia, IVANEI, Giane,
--     Larissa Gomes, Milena, Annelyza Lead)
--   • Logins de teste: desativar pela tela Acessos (Corretor Teste está
--     vinculado à corretora Aline; desvincular antes de criar o login dela)
-- =====================================================================

-- 1. Conferir antes (deve mostrar 10 vendas e 10 leads)
SELECT 'venda' AS tipo, v.valor_vgv::text AS detalhe
FROM vendas v
WHERE v.imobiliaria_id = 'c425b09f-a13f-4960-80db-92521c7cfc56'
  AND v.lead_id IS NULL
UNION ALL
SELECT 'lead', l.nome
FROM leads l
WHERE l.imobiliaria_id = 'c425b09f-a13f-4960-80db-92521c7cfc56'
  AND l.nome ILIKE '%teste%';

-- 2. Apagar (rodar só depois de conferir)
-- BEGIN;
-- DELETE FROM vendas
--  WHERE imobiliaria_id = 'c425b09f-a13f-4960-80db-92521c7cfc56'
--    AND lead_id IS NULL;
-- DELETE FROM leads
--  WHERE imobiliaria_id = 'c425b09f-a13f-4960-80db-92521c7cfc56'
--    AND nome ILIKE '%teste%';
-- COMMIT;
