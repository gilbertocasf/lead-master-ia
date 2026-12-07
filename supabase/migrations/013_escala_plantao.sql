-- =====================================================================
-- 013 — Escala (calendário) de plantões
-- =====================================================================
-- O que faz:
--   ✔ Cria escala_plantao: quem está de plantão em cada dia, por equipe.
--     Uma linha = um corretor escalado num dia. Dia sem nenhuma linha
--     para a equipe = dia sem escala (o plantão fica como estiver).
--   ✔ Cria escala_plantao_virada: último dia em que a escala foi aplicada
--     ao plantão real (corretores.em_plantao) de cada imobiliária.
--   ✔ Cria a função reivindicar_virada_escala(imobiliaria, data): devolve
--     true só para o primeiro pedido do dia, para que a troca diária do
--     plantão aconteça uma única vez mesmo com vários acessos ao mesmo tempo.
--
-- Segurança: RLS ligado e sem políticas. Só o servidor (service_role)
-- lê e grava; o app confere quem é admin, gestor ou corretor antes.
--
-- Segura para reaplicar. Não apaga nem altera dados existentes.
-- =====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS escala_plantao (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  imobiliaria_id UUID NOT NULL REFERENCES imobiliarias(id) ON DELETE CASCADE,
  equipe_id      UUID NOT NULL REFERENCES equipes(id) ON DELETE CASCADE,
  corretor_id    UUID NOT NULL REFERENCES corretores(id) ON DELETE CASCADE,
  data           DATE NOT NULL,
  criado_por     UUID REFERENCES usuarios(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT escala_plantao_corretor_data_unico UNIQUE (corretor_id, data)
);

CREATE INDEX IF NOT EXISTS idx_escala_plantao_imob_data
  ON escala_plantao (imobiliaria_id, data);
CREATE INDEX IF NOT EXISTS idx_escala_plantao_equipe_data
  ON escala_plantao (equipe_id, data);

COMMENT ON TABLE escala_plantao
  IS 'Calendário de plantões: um corretor escalado em um dia. Lido e gravado só pelo servidor.';

ALTER TABLE escala_plantao ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON escala_plantao FROM anon, authenticated;


CREATE TABLE IF NOT EXISTS escala_plantao_virada (
  imobiliaria_id UUID PRIMARY KEY REFERENCES imobiliarias(id) ON DELETE CASCADE,
  data           DATE NOT NULL,
  aplicada_em    TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE escala_plantao_virada
  IS 'Último dia em que a escala foi aplicada ao plantão real de cada imobiliária.';

ALTER TABLE escala_plantao_virada ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON escala_plantao_virada FROM anon, authenticated;


CREATE OR REPLACE FUNCTION reivindicar_virada_escala(p_imobiliaria_id UUID, p_data DATE)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_ok BOOLEAN;
BEGIN
  INSERT INTO escala_plantao_virada AS v (imobiliaria_id, data, aplicada_em)
  VALUES (p_imobiliaria_id, p_data, now())
  ON CONFLICT (imobiliaria_id) DO UPDATE
    SET data = EXCLUDED.data, aplicada_em = now()
    WHERE v.data < EXCLUDED.data
  RETURNING true INTO v_ok;

  RETURN COALESCE(v_ok, false);
END;
$$;

COMMENT ON FUNCTION reivindicar_virada_escala(UUID, DATE)
  IS 'Devolve true apenas no primeiro pedido do dia: quem recebe true aplica a escala ao plantão real. Somente service_role.';

REVOKE ALL ON FUNCTION reivindicar_virada_escala(UUID, DATE)    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION reivindicar_virada_escala(UUID, DATE) TO service_role;

COMMIT;
