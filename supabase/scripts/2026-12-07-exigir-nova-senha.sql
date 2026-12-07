-- =====================================================================
-- Exigir senha nova de todos os acessos que já existem (07/12/2026)
-- =====================================================================
-- Marca trocar_senha = "sair" em todos os logins. No próximo clique, a pessoa
-- é desconectada (middleware.ts), entra de novo com a senha atual e cai na
-- tela /primeiro-acesso, de onde só sai depois de criar a senha nova.
--
-- Rodar UMA vez, no SQL Editor do Supabase, depois de publicar o código que
-- entende a marca "sair". Não é uma migration: rodar de novo exige a troca de
-- novo de todo mundo.
--
-- Para liberar uma pessoa sem a troca (só em caso de necessidade):
--   update auth.users set raw_app_meta_data = raw_app_meta_data - 'trocar_senha'
--   where email = 'email-da-pessoa';
-- =====================================================================

with marcados as (
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"trocar_senha":"sair"}'::jsonb
  where deleted_at is null
  returning 1
)
select count(*) as acessos_marcados from marcados;
