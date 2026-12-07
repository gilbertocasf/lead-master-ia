# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install       # install dependencies
npm run dev       # start dev server at http://localhost:3000
npm run build     # production build
npm run lint      # ESLint 9 (eslint.config.mjs)
```

There is no test suite in this project.

---

## Skill operacional

Antes de iniciar qualquer tarefa de implementação ou planejamento, invocar:

```
/lead-master-product-architect
```

Essa skill contém: identidade do produto, decisões aprovadas, ordem de prioridade, regras de execução e checklist de início de tarefa. Está em `.claude/commands/lead-master-product-architect.md`.

---

## Definição do produto

**Lead Master IA é um distribuidor inteligente de leads para imobiliárias** — não um CRM genérico.

O diferencial competitivo é a distribuição automática com fila de plantão por equipe: lead entra via webhook ou formulário, o sistema roteia para a equipe correta e distribui para o corretor de plantão sem intervenção do gestor.

Não tratar como CRM genérico. CRMs genéricos (RD Station, Pipedrive) não têm esse conceito de fila de plantão com múltiplas equipes. Esse é o diferencial do produto.

---

## Estado atual do projeto

- App publicado na Vercel (a partir de `main`) e conectado ao Supabase real
- **Tudo em São Paulo desde 03/12/2026**: o banco foi copiado para o projeto Supabase `mcygoacnrofuiwdyeweb` (sa-east-1) e as funções da Vercel passaram para `gru1`; as páginas caíram de ~1,0–1,6 s para ~0,2–0,3 s no servidor. A Vercel usa as chaves novas do Supabase (publicável `sb_publishable_…` e secreta `sb_secret_…`), não as legadas, que serão desativadas no início de 2027. O projeto antigo `gpcntrukhttkviecrjee` (Oregon) ficou só como reserva e não recebe mais dados
- Leitura de dados real funcionando; autenticação SSR (login/logout, middleware, RLS)
- **Escrita implementada**: cadastro de lead, distribuição automática, pipeline com histórico, plantão pelo app, distribuição da fila e atribuição manual
- **Migrations 001–015 em produção** (a 015, etapa Cliente em Potencial, a 014, etapa Venda Concluída, e a 013, calendário de plantões, foram aplicadas em 07/12/2026). A 012 (anotações, registro de venda, funções auxiliares do RLS fechadas para anon, índice duplicado removido) foi aplicada em 05/12/2026. A 009 (segurança por equipe) foi aplicada em 20/10/2026 e a 010 e a 011 (estrutura Meta, RPCs de distribuição) em 27/10/2026, todas conferidas pelo item 4 de `docs/setup/aplicar-migrations-009-011.md`. O código que usa a 010 e a 011 entrou em `main` em 28/10/2026 (PR #1) e está em produção
- **Integração Meta (Lead Ads) implementada, aguardando configuração**: webhook `/api/webhooks/meta`, cron `/api/cron/meta`, tela `/integracoes`, página do lead `/leads/[id]`. Passo a passo em `docs/integracao-meta/configuracao.md` e `docs/integracao-meta/checklist-go-live.md`; contrato técnico em `docs/planejamento/contrato-tecnico-meta-leads.md`
- `npm run build` e `npm run lint` rodam localmente e passaram em 27/10/2026, já com Next.js 16; rodar de novo antes de publicar
- A fase de auditorias estratégicas foi **concluída** (Fases 1 a 3.1-D)
- **Prontidão para venda (05/12/2026, publicada em produção no commit `e8e9c71`; fluxos que gravam ainda não testados com login real)**: registro de venda ao fechar o lead (`/api/leads/[id]/venda`, alimenta ranking e VGV), anotações na linha do tempo (`/api/leads/[id]/anotacoes`), botões WhatsApp/Ligar, busca/filtros/paginação em `/leads` (50 por página, filtros na URL), consultas sem o limite de 1.000 linhas (`buscarTodas` em `lib/supabase-queries.ts`), tela `/acessos` (admin cria login, troca senha, desativa) e `/conta` (troca da própria senha). Next 16.5.0. Sem SMTP: senha provisória é criada pelo admin e enviada por WhatsApp
- **Calendário de plantões e senha provisória (07/12/2026, publicados no commit `6a5b974`; migration 013 aplicada em 07/12/2026)**: tela `/calendario` (grade do mês, painel do dia, editar dia, trocar plantão com troca de volta, "Montar o mês" por dia da semana), gravação em `POST /api/escala`, regras em `lib/escala.ts`. A escala vira plantão real (`corretores.em_plantao`) uma vez por dia, no primeiro acesso ou no primeiro lead do dia (layout, `/api/leads`, Meta e cron chamam `viradaDiariaEscala`), e na hora quando o gestor salva a escala de hoje; dia sem escala não muda o plantão. Depende da **migration 013** (`escala_plantao`, `escala_plantao_virada`, `reivindicar_virada_escala`), aplicada; sem ela a tela avisa e nada quebra. Senha provisória agora tem 6 dígitos (mínimo do Supabase) e grava `app_metadata.trocar_senha = true`; o `middleware.ts` manda essa pessoa para `/primeiro-acesso` (APIs respondem 403 `trocar_senha`) até ela criar a própria senha. O relógio "Sem contato há" do pipeline virou um quadro vermelho com letra branca
- **Perdidos, lixeira e senha nova para todos (07/12/2026, publicados no commit `750d344`; script de senha nova rodado em 07/12/2026, 5 acessos marcados)**: o pipeline ganhou a coluna Perdidos (com o motivo da perda) e uma lixeira ao lado do seletor de etapa (`DELETE /api/leads/[id]`, regras de `lib/acesso-lead.ts`: admin, gestor da equipe e o corretor do lead; o histórico vai junto e as vendas ficam). A marca `trocar_senha = "sair"` desconecta a pessoa no próximo clique; ao entrar de novo, a ação de login troca para `true` e ela cai em `/primeiro-acesso`. O script `supabase/scripts/2026-12-07-exigir-nova-senha.sql` marca todos os acessos existentes (rodar uma vez, depois de publicar)
- **Meta sem cadastro de formulário (07/12/2026)**: o anunciante só dá a tarefa Anúncios na Página; ninguém manda ID de formulário. O cron (`/api/cron/meta`) descobre sozinho os formulários ativos de cada Página ativa em `integracoes_meta` (`listarFormulariosDaPagina`): até 60 por rodada, os 20 primeiros de cada Página sempre e o resto em fatias que giram a cada 5 minutos. `META_ACCESS_TOKEN` aceita vários tokens (separados por vírgula, ponto e vírgula ou espaço); `configDaPagina` (em `lib/meta.ts`) escolhe o que cobre a Página e, se for token de usuário, troca pelo token da Página (cache de 30 min). Sem token com acesso, a Página é pulada e sai alerta por e-mail. A tela `/integracoes` mostra "Formulários encontrados na Meta" com a equipe de destino; o vínculo formulário → equipe virou opcional (sem vínculo, vai para o rodízio). Para ligar um cliente novo: colocar em `META_ACCESS_TOKEN` um token que cubra a Página dele e conectar a Página. Também nesta leva: "Desmarcar tudo" em Montar o mês e "Papel" → "Função" nas telas de acesso (os nomes internos `papel_*` não mudaram)
- **Plantão em vários meses e lead do corretor (07/12/2026)**: "Montar o mês" deixa escolher em quais meses aplicar a escala (os 12 a partir do mês aberto, com "Marcar os 12" e "Limpar meses"); `montar_mes` recebe `meses` como lista de "AAAA-MM" (1 a 12, até 23 meses à frente do mês atual; ainda aceita só `mes`), apaga por faixas de datas (meses seguidos viram uma faixa) e grava em lotes de 1.000 linhas. O corretor agora cadastra lead em `/leads` (`NovoLeadModal` com `modoCorretor`): o servidor usa o corretor ligado ao login (`corretores.usuario_id`) e a equipe dele, ignora equipe/corretor do payload, não manda e-mail para ele e devolve as marcas `ultimo_lead_recebido_em` do corretor e da equipe ao valor anterior, para o cliente próprio não tirar a vez dele no rodízio. Duplicata em 24 h responde sem o nome do lead existente
- **Editar lead (07/12/2026)**: botão "Editar" no cartão "Dados do lead" (`components/lead/EditarLeadModal.tsx`) para nome, telefone, interesse, faixa de valor e observações; grava em `PATCH /api/leads/[id]` com as regras de `acessarLead` (admin, gestor da equipe e o corretor do lead), só os campos que mudaram (telefone recalcula `telefone_normalizado`). Cada edição entra na linha do tempo como `anotacao` com `dados.edicao = true` e a lista de/para (aparece como "Dados alterados"), sem migration. Nos leads perdidos, as observações são o motivo da perda mostrado no pipeline
- **Excluir acesso (07/12/2026)**: lixeira em cada linha de `/acessos` (menos na própria), com confirmação "Excluir de vez"; `DELETE /api/usuarios/[id]` (só admin) tira o corretor do plantão, apaga o login no Supabase Auth (a linha em `usuarios` vai junto por `ON DELETE CASCADE`) e apaga a linha se sobrar. Leads, vendas, histórico, escala e o cadastro de corretor ficam e só perdem o vínculo (`ON DELETE SET NULL`); o corretor volta para a lista de corretores sem login e o e-mail fica livre
- **Checklist da venda (07/12/2026)**: cartão na página do lead (`components/lead/ChecklistVenda.tsx`) com as etapas Avaliação, Conformidade, Assinatura do Contrato, Prefeitura / Cartório, Comando de Pagamento, Pagamento e Imóvel Entregue (`lib/checklist.ts`), marcadas na ordem (só a próxima marca, só a última desmarca). Grava em `POST /api/leads/[id]/checklist` (regras de `acessarLead`) como `anotacao` com `dados.checklist = true` em `historico_leads`, sem migration; o estado de cada etapa é o registro mais recente dela, e a linha do tempo mostra "Etapa concluída"/"Etapa desmarcada". O checkbox muda na hora do clique e grava em segundo plano (fila de gravações na ordem dos cliques, volta atrás se o servidor recusar, `router.refresh()` só quando a fila esvazia); o estado vindo do servidor só substitui o da tela quando não há gravação pendente
- **Venda Concluída e filtro de 1 ano (07/12/2026, migration 014 aplicada em 07/12/2026)**: etapa `venda_concluida` no pipeline, entre Fechado e Perdidos (`lead_status` ganhou o valor; `TODOS_STATUS` e `leadEncerrado` em `lib/types.ts`). O corretor leva o lead até Fechado e marca o checklist; só gestor (da equipe) ou administrador leva para Venda Concluída, e só se o lead estiver em Fechado, com venda registrada e as 7 etapas marcadas (`PATCH /api/leads/[id]/status`: `so_gestor_conclui`, `precisa_estar_fechado`, `venda_nao_registrada`, `checklist_incompleto`). Em Venda Concluída o corretor não muda a etapa, não corrige o valor nem exclui o lead (`venda_concluida_travada`) e o checklist fica travado para todos. O ranking, o VGV e os KPIs contam só vendas com `vendas.concluida_em` preenchida; um gatilho (`trg_leads_venda_concluida`) preenche ao entrar na etapa e limpa ao sair. Vendas sem lead foram marcadas como concluídas na migration. O gestor conclui pelo seletor de etapa (com confirmação) ou pelo botão "Concluir venda" no checklist. O filtro Entrada de `/leads` agora vai até "Último ano (12 meses)" (`periodo=180` e `365`)
- **Ranking VGV por período (07/12/2026)**: abas Mensal, Trimestral e Anual com setas para períodos anteriores (`lib/periodo-ranking.ts`; URL `?periodo=mes|trimestre|ano&ano=&mes=&tri=`, padrão o mês atual, sem ir para o futuro). A venda entra no período pela data de conclusão (`vendas.concluida_em`, horário de Brasília; sem ela, `data_venda`). Admin vê geral ou por equipe, gestor só a equipe dele, corretor vê "Meu VGV" só com os próprios números (o menu dele ganhou o Ranking VGV) e captador continua sem acesso
- **Etapas renomeadas e Cliente em Potencial (07/12/2026, migration 015 aplicada em 07/12/2026)**: na tela, `visita` virou "Cliente em Atendimento" e `proposta` virou "Cliente Aprovado" (os nomes internos não mudaram, só `STATUS_LABEL`); a etapa nova `potencial` ("Cliente em Potencial", roxa) fica entre as duas. Ordem do pipeline: Novo, Em contato, Cliente em Atendimento, Cliente em Potencial, Cliente Aprovado, Fechado, Venda Concluída, Perdidos

---

## Fase atual: implementação

As auditorias estratégicas foram concluídas. As decisões estão documentadas em:

- `docs/DECISOES-ARQUITETURA.md` — decisões aprovadas de arquitetura
- `docs/auditorias/` — análises detalhadas das fases anteriores

**Antes de implementar qualquer funcionalidade, consultar esses documentos.**

Não reabrir discussões sobre Vercel 404, Root Directory, ou mock-data vs. Supabase — essas questões foram resolvidas. Só revisitar se houver nova evidência concreta.

---

## Foco técnico imediato (Fases 4–6)

Implementar nesta ordem:

1. **Captura de leads** — formulário modal com campos mínimos + webhook `POST /api/leads`
2. **Origem obrigatória** — campo `origem` obrigatório em toda entrada de lead
3. **Deduplicação por telefone** — janela de 24h; se lead com mesmo telefone existir, não criar duplicata
4. **Roteamento para equipe** — `equipe_id` no payload usa a equipe diretamente; sem `equipe_id`, rodízio entre equipes ativas
5. **Distribuição automática para corretor** — round-robin com fairness (`ultimo_lead_recebido_em`)
6. **Histórico do lead** — tabela `historico_leads` registra cada evento desde a entrada
7. **Pipeline funcional** — mover lead entre status com registro de histórico e SLA visual

---

## Regras obrigatórias

1. **Nunca alterar `schema.sql`** sem confirmação explícita do usuário.
2. **Nunca alterar `package.json`** sem confirmação explícita do usuário.
3. **Nunca fazer deploy ou push** sem confirmação explícita do usuário.
4. Antes de implementar qualquer funcionalidade, consultar `docs/DECISOES-ARQUITETURA.md` e as auditorias relevantes.
5. Antes de sugerir qualquer correção em código de aplicação, descrever o que será feito e aguardar autorização.

---

## MCP Servers

| Servidor | Status |
|----------|--------|
| context7 | Instalado e conectado |
| supabase | Não instalado |
| playwright | Não instalar agora |

---

## Riscos conhecidos

- **Validação só manual**: em 28/10/2026 o preview do PR #1 foi testado contra o Supabase real (login, todas as telas, plantão, cadastro com distribuição, bloqueio de telefone repetido em 24h, `/integracoes`); a versão de celular não foi testada. A Vercel publica `main` automaticamente, então testar o preview antes de cada merge.
- **Supabase gratuito pausa**: o projeto pausa após ~7 dias sem uso e o site para sem aviso (aconteceu em 02/12/2026). Resolver com "Resume project" no painel; evitar com o cron externo chamando `/api/cron/meta` (consulta o banco) ou com o plano Pro.
- **Variáveis `NEXT_PUBLIC_` na Vercel**: precisam ser do tipo Config; a Vercel não deixa salvar variável `NEXT_PUBLIC_` do tipo Secret. Ver o valor ou republicar pode pedir código enviado ao e-mail da conta.
- **Escopo do gestor após a 009**: gestor sem `equipe_id` não vê nenhum lead, corretor ou venda. Ao criar gestores, sempre definir a equipe.
- **Integração Meta depende de configuração externa**: variáveis (`META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_ACCESS_TOKEN`, `CRON_SECRET`, `ALERTA_EMAILS`), app na Meta, webhook, instalação na Página e cron. Acesso Avançado (Análise do App e Verificação da Empresa) só é necessário para Páginas de terceiros.
- **Cron e plano da Vercel**: no plano Hobby só cron diário; um `vercel.json` com cron mais frequente faz o deploy falhar. Por isso o repositório não traz `vercel.json`. Em Hobby, usar agendador externo chamando `GET /api/cron/meta` com `Authorization: Bearer <CRON_SECRET>`.
- **Token da Meta**: token de 60 dias expira e interrompe a leitura de leads (há alerta por e-mail); preferir token de Usuário do Sistema sem expiração.
- **`valor_vgv` em `vendas`**: a coluna manteve o nome original após a migration 002 (que não renomeia colunas). `fetchVendas()` seleciona `valor_vgv` — correto. O arquivo `supabase/schema.v2.sql` planejou renomear para `valor`, mas nunca foi aplicado.
- **`schema.v2.sql` não deve ser aplicado**: começa com `DROP TABLE ... CASCADE`. Se executado sobre o banco com dados, apaga tudo. O banco usa as migrations, não o schema.v2.
- **Sem suíte de testes**: a validação é manual (ver roteiro de demo e checklist de go-live).
- **Next 16**: `cookies()`, `headers()`, `params` e `searchParams` são assíncronos (sempre com `await`). `middleware.ts` está obsoleto em favor de `proxy.ts` (que roda em Node, não em Edge); o build só avisa, a troca não foi feita. Exige Node 20.9 ou superior na Vercel. Se o `next dev` falhar com erro de fonte do `next/font/google`, apagar a pasta `.next`.

---

## O que não fazer agora

- Não instalar Playwright MCP.
- Não instalar Supabase MCP (ainda — avaliar quando a implementação avançar).
- Não criar novas páginas ou features além das definidas no foco técnico imediato.
- Não refatorar código existente sem autorização.
- Não assumir que qualquer parte do app funciona sem verificar.

---

## Architecture

**Lead Master IA** is a real-estate lead distribution platform built with Next.js 16 App Router (React 19), TypeScript, and Tailwind CSS. It has no external UI library — all icons are inline SVG.

### Data layer (dual-mode)

The app runs in two modes decided at boot by the presence of env vars:

- **Mock mode** (default, no `.env.local`): all data comes from `lib/mock-data.ts`. No network calls. Auth middleware bypasses all protection.
- **Supabase mode**: set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`. `hasSupabaseEnv` (exported from `lib/supabase.ts`) is the boolean flag all queries check.

**Supabase clients (three distinct files):**
- `lib/supabase-browser.ts` — `createBrowserClient` for Client Components
- `lib/supabase-server.ts` — `createServerClient` with Next.js cookies, for Server Components and Server Actions
- `lib/supabase-admin.ts` — `createClient` with service_role key; server-only; throws if imported in browser

`lib/supabase-queries.ts` is the single data access layer. Each `fetch*` function uses `createSupabaseServer()` internally. In Supabase mode, errors throw clearly instead of falling back to mock — the silent fallback was removed. Pages call `fetchTudo()` (a `Promise.all` over all four fetch functions) and pass the result to derived functions (`getKPIs`, `getRanking`, `getFunil`, `getProximoPlantao`).

**Table name**: `TABELA_PISTAS = "leads"` — the constant was already corrected to match the real table name in the database.

### Domain model (`lib/types.ts`)

Key types: `Lead`, `Corretor`, `Equipe`, `Venda`, `RankingItem`. The pipeline has six statuses: `novo → em_contato → visita → proposta → fechado | perdido`. `PIPELINE_ORDER` excludes `perdido` from the active funnel. Ranking VGV counts only `Venda` records (closed sales), not leads with `status = "fechado"`.

### Pages (all Server Components)

Each page is an async Server Component that calls `fetchTudo()` and renders inline. No client-side data fetching. The only Client Component is `AppShell` (manages the mobile drawer state).

Protected pages live under the `app/(app)/` route group and are wrapped by `app/(app)/layout.tsx` (AppShell). The login page lives at `app/login/` with no shell.

| Route | File |
|-------|------|
| `/` | `app/(app)/page.tsx` |
| `/leads` | `app/(app)/leads/page.tsx` |
| `/pipeline` | `app/(app)/pipeline/page.tsx` |
| `/corretores` | `app/(app)/corretores/page.tsx` |
| `/equipes` | `app/(app)/equipes/page.tsx` |
| `/ranking` | `app/(app)/ranking/page.tsx` |
| `/login` | `app/login/page.tsx` |

### Layout

`app/layout.tsx` — root layout, fonts only (no shell).  
`app/(app)/layout.tsx` — protected group layout: `AppShell` → `Sidebar` + `Topbar` + `<main>`. The sidebar is a fixed 64-unit column on desktop; on mobile it becomes a drawer controlled by `AppShell`'s `menuOpen` state.  
`middleware.ts` — intercepts every request; in Supabase mode redirects unauthenticated users to `/login` and authenticated users away from `/login`.

### Design tokens (Tailwind)

The theme is dark ("sala de operação"): `base-*` for backgrounds, `ink-*` for text, `action` (blue `#3B82F6`) for interactive elements, `gold` (`#D4A636`) for ranking/VGV accents, `win`/`loss`/`warn` for semantic states. Use `.tnum` utility class for numeric values in tables and KPI cards.

### Formatting (`lib/format.ts`)

All currency/date formatting targets pt-BR locale. Use `formatBRLCompact` for abbreviated currency (e.g. "R$ 1,2 mi"), `formatPercent`, and `timeAgo` for relative timestamps.
