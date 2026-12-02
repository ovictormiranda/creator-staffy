# Plano 07b1: Estúdio (tela Hoje) e agenda da rotina — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tela Hoje organizada (frase do dia, seu dia, semana, revisar, Meus produtos, histórico com filtros) e uma agenda da rotina inteira (dia/semana/mês, recorrência, Aconteceu/Adiei/Cancelei, privacidade por tipo, avisos push opcionais e link .ics).

**Architecture:** Tabelas novas com RLS (visibilidade `equipe`/`so_eu` no banco). Regras puras e testáveis em `app/src/lib/agenda/*` (recorrência num subconjunto de RRULE expandido no fuso de São Paulo, sem biblioteca), rotas com injeção de dependências (padrão `rotas.ts` do plano 06), telas em Server Components que leem com o RLS e componentes cliente para interação. Avisos: `pg_cron` + `pg_net` no Supabase chamam `/api/avisos/disparar` a cada minuto; envio por Web Push (`web-push`).

**Tech Stack:** Next.js 16, React 19, Supabase (RLS, pg_cron, pg_net, Vault), `web-push`, Anthropic Messages API (fetch, sem SDK), Vitest, Postgres embutido, design system próprio, Taste Skill (checagem visual).

**Spec:** `docs/superpowers/specs/2026-12-02-07b1-estudio-agenda-design.md` (aprovado em 02/12). Referência visual: artifact "Estúdio: esboços" (direção A em Hoje; agenda da B na aba Agenda).

## Global Constraints

- Fuso único `America/Sao_Paulo`; "hoje" é a data local de São Paulo, nunca `toISOString()`.
- Tipos: `gravacao`, `live`, `treino`, `estudo`, `trabalho`, `casa`, `outro`. Visibilidade padrão: `equipe` para gravacao/live, `so_eu` para os demais.
- Aviso desligado por padrão; antecedências aceitas: 0, 5, 15, 30, 60, 1440 min (padrão ao ligar: 15).
- Status de ocorrência: `aconteceu` | `adiado` | `cancelado`. Status de sessão "feita": `bruto`, `gravado`, `validando`, `validado`; ordem completa `preparando` → `pronto` → `gravando` → `bruto` → `gravado` → `validando` → `validado`.
- Textos pt-BR do DESIGN.md (você, frases curtas, verbos nos botões, sem emoji, sem exclamação). Um destaque acid por tela (o "agora"). Alvos de 44 px.
- Versículo: texto nunca gerado pela IA; vem da lista curada (Task 6). Frases sem autor.
- Segredos novos só no servidor: `VAPID_PRIVATE_KEY`, `AVISOS_SECRET`; públicos: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. `check:bundle` cobre os novos.
- Tudo que mexe em contas (chaves VAPID, Vault, pg_cron, variáveis no Vercel, prod) é do Victor, guiado, com aprovação para prod.

## Review Focus

1. Compromisso semanal criado numa segunda às 23:30 de São Paulo aparece na segunda (não na terça em UTC); todo dia 31 pula os meses sem 31. Teste na Task 2.
2. Operador não vê o treino `so_eu` da dona nem pelo feed .ics, e o celular dele não recebe o aviso dela. Testes nas Tasks 1, 9 e 10.
3. O disparo roda duas vezes no mesmo minuto (ou atrasa 3 min) → cada aviso sai exatamente uma vez. Teste na Task 9.
4. "Adiei" com nova data e depois "editar todos" → a ocorrência adiada e o status ficam; "este e os próximos" corta a série sem perder o passado. Teste na Task 3.
5. Gravação antiga (tabela `agenda`) e nova do mesmo produto no mesmo dia → aparece e conta uma vez. Teste na Task 4.

---

### Task 1: Migração da agenda, avisos, frases e feed

**Files:** Create `supabase/migrations/20261202000100_agenda.sql`, `supabase/tests/70_agenda.test.sql`; Modify `app/src/lib/supabase/database.types.ts` (à mão, só as tabelas novas).

**Interfaces — Produces:**
- `compromissos` (id, creator_id, criado_por uuid → auth.users, tipo, titulo text not null, produto_id null (obrigatório se tipo=gravacao: CHECK), sessao_id null, dia_inteiro bool, inicio timestamptz, fim timestamptz (fim > inicio), rrule text null, visibilidade `equipe`|`so_eu`, aviso_min int null (null = desligado; CHECK nos valores aceitos), observacao, created_at, updated_at, deleted_at). FKs compostas com creator_id como no resto.
- `compromisso_ocorrencias` (id, creator_id, compromisso_id, inicio_original timestamptz, novo_inicio, novo_fim null, status null, marcado_em, UNIQUE (compromisso_id, inicio_original)).
- `avisos_push` (id, user_id, endpoint UNIQUE, p256dh, auth, aparelho, ativo bool, criado_em, ultima_falha). `avisos_enviados` (compromisso_id, inicio_ocorrencia, enviado_em, PK (compromisso_id, inicio_ocorrencia)). `frases_do_dia` (creator_id, dia date, tipo, texto, referencia null, aplicacao, PK (creator_id, dia)). `agenda_feed` (user_id, creator_id, token text UNIQUE, criado_em, PK (user_id, creator_id)).
- RLS: `compromissos`/`compromisso_ocorrencias` ler = membro E (visibilidade='equipe' OU criado_por = auth.uid()); escrever = escrita na creator E (visibilidade='equipe' OU criado_por = auth.uid()); `criado_por` forçado = auth.uid() no INSERT (gatilho). `avisos_push`: só as próprias linhas (SELECT/INSERT/UPDATE). `frases_do_dia`: membros leem; só service_role escreve. `avisos_enviados` e `agenda_feed`: só service_role (o feed é gerado por rota do servidor). Sem DELETE para authenticated.
- [ ] **Step 1: Teste que falha** (`70_agenda.test.sql`): dona cria treino → visibilidade `so_eu`; operador não vê nem altera; dona marca `equipe` → operador vê; operador cria gravação → dona vê e edita; mentora lê gravação e não escreve; gravação sem produto falha; fim antes do início falha; aviso_min 7 falha; usuário não lê `avisos_push` de outro; authenticated não escreve em `frases_do_dia`, `avisos_enviados`, `agenda_feed`; o laço do `30_endurecimento` continua verde.
- [ ] **Step 2:** `make db-test` → FAIL. **Step 3:** migração. **Step 4:** PASS. **Step 5: Commit** (`feat(db): agenda, avisos, frase do dia e feed`).

### Task 2: Recorrência (subconjunto de RRULE no fuso de São Paulo)

**Files:** Create `app/src/lib/agenda/recorrencia.ts`, `recorrencia.test.ts`, `app/src/lib/agenda/tempo.ts`, `tempo.test.ts`.

**Interfaces — Produces:**
- `tempo.ts`: `FUSO = "America/Sao_Paulo"`; `hojeLocal(agora?: Date): string` (AAAA-MM-DD); `paraUtc(diaLocal: string, hora: string /*HH:mm*/): Date`; `partesLocais(d: Date): { dia: string; hora: string; diaSemana: 0..6 }` (via `Intl.DateTimeFormat`, nunca offset fixo).
- `recorrencia.ts`: `type Regra = { freq: "DAILY"|"WEEKLY"|"MONTHLY"; intervalo: number; dias?: ("MO"|"TU"|"WE"|"TH"|"FR"|"SA"|"SU")[]; ate?: string /*AAAA-MM-DD*/; vezes?: number }`; `lerRegra(rrule: string): Regra` (lança em FREQ/partes fora do subconjunto); `escreverRegra(r: Regra): string`; `interface Serie { id; inicio: Date; fim: Date; diaInteiro: boolean; rrule: string | null }`; `interface Excecao { inicioOriginal: Date; novoInicio?: Date; novoFim?: Date; status?: "aconteceu"|"adiado"|"cancelado" }`; `interface Ocorrencia { serieId; inicioOriginal: Date; inicio: Date; fim: Date; status: Excecao["status"] | null; movida: boolean }`; `expandir(s: Serie, excecoes: Excecao[], de: Date, ate: Date): Ocorrencia[]` (ordenado; mantém hora local; ocorrência adiada aparece no lugar original com status `adiado` e a nova data aparece como `movida` na nova posição); `cortarSerie(rrule: string, antesDe: string): string` (UNTIL = dia anterior, para "este e os próximos").
- [ ] **Step 1: Testes que falham:** semanal TU,TH 07:00 por 2 semanas → 4 ocorrências às 07:00 locais; evento criado 23:30 local de segunda cai na segunda (Review Focus 1); mensal no dia 31 de jan a mai → jan, mar, mai; `vezes: 3`; `ate` inclusivo; dia inteiro; exceção cancelada fica com status; exceção movida aparece duas vezes (original `adiado`, nova `movida`); `lerRegra("FREQ=YEARLY")` lança; `escreverRegra(lerRegra(x)) === x` para 5 regras; `cortarSerie`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5: Commit** (`feat(agenda): recorrência no fuso de São Paulo`).

### Task 3: Rotas da agenda (criar, editar, apagar, marcar, adiar)

**Files:** Create `app/src/lib/agenda/rotas.ts`, `rotas.test.ts`, `app/src/lib/agenda/deps.ts`, `app/src/app/api/agenda/[acao]/route.ts`.

**Interfaces:**
- Consumes: Task 2; `lerPedidoJson`, `json` (`@/lib/http/pedido`).
- Produces: `tratarAgenda(acao: "criar"|"editar"|"apagar"|"marcar"|"adiar", req: Request, deps: DepsAgenda): Promise<Response>`; `DepsAgenda` com `usuario()`, `creatorAtual()`, e um repositório (`criar`, `ler`, `atualizar`, `apagarLogico`, `gravarExcecao`) usando o cliente com RLS. Escopos de editar/apagar: `"so_esta"` (exceção), `"esta_e_proximas"` (`cortarSerie` + nova série a partir da ocorrência), `"todas"` (altera a série; exceções com status ficam). `marcar {id, inicioOriginal, status}`; `adiar {id, inicioOriginal, novoInicio, novoFim}` grava status `adiado` + nova data. Corpo validado por Zod (tipo, título 1–120, horários, rrule via `lerRegra`, visibilidade, aviso_min aceito).
- [ ] **Step 1: Testes que falham** (deps falsas): criar treino sem visibilidade → `so_eu`; gravação sem produto → 400; rrule inválida → 400; editar "todas" preserva exceção `adiado` (Review Focus 4); "esta_e_proximas" chama `cortarSerie` e cria série nova com mesmo tipo/aviso; marcar status fora da lista → 400; sem login → 401; item de outra creator (repositório devolve null) → 404.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (repositório real com `criarClienteServidor`; RLS decide). **Step 4:** PASS + `check`. **Step 5: Commit** (`feat(agenda): rotas de compromissos`).

### Task 4: Leitura da agenda (período) com a agenda antiga

**Files:** Create `app/src/lib/agenda/periodo.ts`, `periodo.test.ts`, `app/src/lib/agenda/legado.ts`, `legado.test.ts`.

**Interfaces — Produces:** `interface ItemAgenda { chave: string; tipo; titulo; inicio: Date | null /*null = sem horário*/; fim: Date | null; status; movida; visibilidade; produtoId: string | null; origem: "compromisso" | "legado"; serieId?: string; feita: boolean }`; `montarPeriodo(series: Serie & {...}[], excecoes, legado: { dia: string; itens: unknown[] }[], sessoes: { id: string; status: string }[], de: string, ate: string): ItemAgenda[]`; `gravacaoFeita(i): boolean` (Aconteceu ou sessão ligada em `bruto`+); `resumoSemana(itens, segunda: string): { dia: string; programadas: number; feitas: number }[]`. Legado: itens não removidos do jsonb (`pid`, `nome`, `origem`, `sessoes[]`) viram gravações sem horário; somem quando há gravação nova do mesmo produto no mesmo dia.
- [ ] **Step 1: Testes que falham:** item legado com sessão `gravado` → `feita`; com `preparando` → não; legado + compromisso do mesmo produto e dia → 1 item e contagem 1 (Review Focus 5); `resumoSemana` de seg a dom; ordenação (sem horário primeiro, depois por início).
- [ ] **Step 2–4** RED/GREEN. **Step 5: Commit** (`feat(agenda): período e agenda antiga`).

### Task 5: Dados da tela Hoje (produtos, histórico, revisar)

**Files:** Create `app/src/lib/estudio/hoje.ts`, `hoje.test.ts`, `app/src/lib/estudio/consultas.ts` (server-only).

**Interfaces — Produces:** `interface CardProduto { id; nome; fotoVideoId: string | null; sessoes; videos; aprovados; postados }`; `montarProdutos(produtos, amostras, sessoes, videos): CardProduto[]` (amostra `tenho` ou com sessão; foto = `produtos.dados.foto_video_id` se ainda existe, senão vídeo aprovado mais recente com capa; ordem: última sessão mais recente primeiro); `type FiltroHistorico = "todos"|"gravados"|"postados"`; `montarHistorico(sessoes, videos, filtro, verTestes): LinhaHistorico[]`; `paraRevisar(videos): number` (pendentes, sem lixeira); `consultasHoje(creatorId)` busca tudo em paralelo com o cliente RLS.
- [ ] **Step 1: Testes que falham:** produto sem amostra e sem sessão fica de fora; foto escolhida apagada cai na mais recente; filtros (gravados = status `bruto`+, postados = ≥1 `postado_em`); testes ocultos por padrão; vídeos na lixeira não contam.
- [ ] **Step 2–4** RED/GREEN. **Step 5: Commit** (`feat(estudio): dados da tela Hoje`).

### Task 6: Frase do dia

**Files:** Create `app/src/lib/frase/versiculos.ts` (gerado), `app/scripts/gerar-versiculos.mjs`, `app/src/lib/frase/frase.ts`, `frase.test.ts`, `app/src/lib/frase/reserva.ts`, `app/src/app/api/frase/route.ts`; Modify `env.server.ts` (`ANTHROPIC_MODEL` opcional, padrão `claude-haiku-4-5`).

**Interfaces — Produces:** `VERSICULOS: { ref: string; texto: string }[]` (60 a 100 versículos de ânimo, constância, trabalho, gratidão), extraídos por script de um texto bíblico em **domínio público** (Almeida; registrar a fonte e a licença no topo do arquivo; se não houver Almeida em domínio público confiável, usar a Bíblia Livre CC BY com atribuição e ledgerar a decisão para o Victor); `tipoDoDia(dia: string): "motivacional"|"inspiracional"|"versiculo"` (rodízio determinístico); `obterFrase(creatorId, dia, deps): Promise<Frase>` (lê `frases_do_dia`; senão gera e grava com service_role; concorrência: `ON CONFLICT DO NOTHING` e relê); `gerarFrase(tipo, versiculo | null, deps.anthropic)` com prompt fixo; resposta JSON `{ texto, aplicacao }` validada por Zod (texto ≤ 220, aplicação ≤ 400); no versículo a IA só devolve `aplicacao` e o texto vem da lista; falha/timeout 8 s → `RESERVA` (12 frases fixas com aplicação). `GET /api/frase` (logado) devolve a frase do dia da creator atual.
- [ ] **Step 1: Testes que falham:** frase já guardada não chama a IA; versículo usa texto da lista mesmo se a IA devolver outro `texto`; JSON inválido → reserva; resposta da IA com autor ("— Fulano") é limpa ou cai na reserva; rodízio estável por dia; script gera arquivo com refs únicas.
- [ ] **Step 2–4** RED/GREEN. **Step 5: Commit** (`feat(frase): frase do dia com versículos conferidos`).

### Task 7: Casca do app (navegação, creator atual, Mais)

**Files:** Create `app/src/app/app/_componentes/Casca.tsx`, `app/src/lib/estudio/creatorAtual.ts` (+ teste), `app/src/app/app/mais/page.tsx`, `app/src/app/app/videos/page.tsx`; Modify `app/src/app/app/layout.tsx`, remove uso de `AreaMinima`.

**Interfaces — Produces:** `escolherCreator(creators: MinhaCreator[] & {id}[], cookie: string | undefined): {id, nome, papel} | null` (cookie `cs-creator` válido, senão a primeira em que é dona, senão a primeira); casca com `NavSidebar collapse="auto"` (≥720 px) e `TabBar` (<720 px): Estúdio `/app`, Agenda `/app/agenda`, Vídeos `/app/videos` ("chega em breve"), Mais `/app/mais` (trocar creator quando houver mais de uma, sair, link .ics da Task 10, avisos da Task 9, instalar no iPhone).
- [ ] **Step 1: Testes que falham:** `escolherCreator` (cookie de creator que não é mais membro é ignorado); casca marca o item ativo pela rota. **Step 2–4.** **Step 5: Commit** (`feat(app): navegação e creator atual`).

### Task 8: Telas Hoje e Agenda, e ficha do compromisso

**Files:** Create `app/src/app/app/page.tsx` (substitui), `app/src/app/app/_componentes/{CabecalhoDia,FraseDoDia,SeuDia,EstaSemana,ParaRevisar,MeusProdutos,Historico,FichaCompromisso,SeletorProduto}.tsx`, `app/src/app/app/agenda/page.tsx`, `app/src/app/app/agenda/_componentes/{VisaoDia,VisaoSemana,VisaoMes}.tsx`, testes `*.test.tsx`.

**Interfaces:** Consumes Tasks 2–7. Layout do artifact: Hoje = título "**Terça,** 2 de dezembro" + frase (1 linha com reticências; toque abre `Modal` com frase, referência e aplicação); grade de 2 colunas ≥720 px (Seu dia em `Card tone="ink"`, à direita Esta semana e Para revisar); Meus produtos (rolagem lateral com scroll-snap, setas no desktop; card → resumo com "Programar gravação" e "Trocar foto"); Histórico (`SegmentedControl` Todos/Gravados/Postados, "Mostrar testes"). Agenda = `SegmentedControl` Dia/Semana/Mês, anterior/próximo/Hoje, blocos por tipo (cores dos tokens; acid só no "agora"; adiado/cancelado riscado), toque em horário vazio cria, toque em bloco abre a ficha. Ficha (Modal sheet): tipo, título, produto (gravação), dia/horário ou dia inteiro, repetir (Não repete/Todo dia/Toda semana com dias/Todo mês/Personalizar intervalo), "Mostrar para a equipe" (`Switch`, padrão pelo tipo), "Me avisar" (`Switch` desligado + antecedência), observação; após o horário: Aconteceu/Adiei/Cancelei (Adiei abre data/hora nova); ao editar/apagar série: perguntar escopo.
- [ ] **Step 1: Testes que falham** (Testing Library): frase truncada abre o modal; filtros do histórico trocam a lista; ficha de treino nasce com "Mostrar para a equipe" desligado e "Me avisar" desligado; ao ligar o aviso aparece 15 min; editar série pergunta o escopo; botões de status só depois do horário; visão Semana posiciona bloco 09:30–11:00 na terça.
- [ ] **Step 2–4.** **Step 5:** checagem visual com o Taste Skill (`npx skills add Leonxlnx/taste-skill`) em 390, 834 e 1280 px, claro e escuro, no preview; corrigir até passar (sem rolagem horizontal, sem texto colado na borda). **Step 6: Commit** (`feat(estudio): telas Hoje e Agenda`).

### Task 9: PWA e avisos push

**Files:** Create `app/public/manifest.webmanifest`, `app/public/icons/*` (192, 512, maskable, apple-touch), `app/public/sw.js`, `app/src/lib/avisos/{disparo.ts,disparo.test.ts,inscricao.ts,deps.ts}`, `app/src/app/api/avisos/[acao]/route.ts` (`inscrever`, `cancelar`, `disparar`), `app/src/app/app/mais/_componentes/Avisos.tsx`, `supabase/manual/avisos-cron.sql`; Modify `app/src/app/layout.tsx` (manifest, theme-color, apple meta), `env.server.ts`, `check-bundle-secrets.mjs`, `app/package.json` (`web-push`, versão exata), `cabecalhos.ts` se a CSP exigir.

**Interfaces — Produces:** `devidos(itens: { compromissoId; inicio: Date; avisoMin: number; criadoPor: string }[], agora: Date, toleranciaMin = 5): ...[]` (aviso em `[agora − 5 min, agora]`); `disparar(deps, agora)`: busca compromissos com aviso (service_role), expande ±1 dia, filtra `devidos`, grava em `avisos_enviados` com `ON CONFLICT DO NOTHING` **antes** de enviar e só envia quem inseriu, manda para as inscrições ativas **do criador**, desativa 404/410; corpo: título + horário ("Live às 20:00"), sem dados de outros. `disparar` exige `Authorization: Bearer <AVISOS_SECRET>` (mesmo `autorizadoPeloCron`). `avisos-cron.sql`: guarda `AVISOS_SECRET` e a URL no Vault e agenda `cron.schedule('avisos', '* * * * *', ...net.http_post...)` — aplicado à mão pelo Victor.
- [ ] **Step 1: Testes que falham:** duas chamadas no mesmo minuto → 1 envio (Review Focus 3); atraso de 3 min ainda envia; 6 min não; aviso do treino da dona não vai para a inscrição do operador (Review Focus 2); ocorrência cancelada não avisa; adiada avisa no novo horário; sem segredo → 401; 410 desativa a inscrição.
- [ ] **Step 2–4.** **Step 5: Commit** (`feat(avisos): PWA e avisos push`).

### Task 10: Link de assinatura (.ics)

**Files:** Create `app/src/lib/agenda/ics.ts`, `ics.test.ts`, `app/src/app/api/agenda/feed/[token]/route.ts`, `app/src/app/app/mais/_componentes/LinkAgenda.tsx`, rota `POST /api/agenda/feed-token` (criar/trocar).

**Interfaces — Produces:** `gerarIcs(series, excecoes, nomeCalendario): string` (RFC 5545: `VTIMEZONE` de São Paulo, `DTSTART;TZID=`, `RRULE`, `EXDATE` para canceladas, `RECURRENCE-ID` para movidas, `VALUE=DATE` para dia inteiro, linhas dobradas em 75 octetos, CRLF, escape de `,;\`, sem `VALARM`); a rota acha o dono do token (service_role) e aplica **a mesma regra de visibilidade** do RLS para aquele usuário; token de 32 bytes aleatórios; `Cache-Control: private, max-age=300`; token desconhecido → 404.
- [ ] **Step 1: Testes que falham:** feed do operador não tem o treino `so_eu` da dona (Review Focus 2); título com vírgula e acento escapado; linha longa dobrada; movida sai com `RECURRENCE-ID`; cancelada em `EXDATE`; trocar token invalida o antigo.
- [ ] **Step 2–4.** **Step 5: Commit** (`feat(agenda): link de assinatura .ics`).

### Task 11: Aplicar (Victor, com aprovação para prod) e documentação

1. Gerar chaves VAPID (`npx web-push generate-vapid-keys`) e `AVISOS_SECRET` (`openssl rand -hex 32 | pbcopy`); guardar em `credentials.env`; Vercel: `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (Config), `VAPID_PRIVATE_KEY`, `AVISOS_SECRET` (Secret), `ANTHROPIC_API_KEY` (Secret, se ainda não houver) em Preview e Production.
2. Staging: `db push --remote`; no SQL Editor, habilitar `pg_cron` e `pg_net` e rodar `supabase/manual/avisos-cron.sql` com os valores do staging. Preview: o agente confere Hoje, Agenda, ficha, frase, feed (assinar no iPhone) e um aviso real no iPhone com o app na tela de início.
3. **Aprovação**; prod: mesmo caminho + merge na `main`.
4. Docs: `docs/setup.md` (variáveis, Vault/pg_cron, instalar no iPhone, feed), `docs/architecture.md` (agenda e avisos), roteiro (07b1 feito; 07b2 próximo). `make check` verde.
