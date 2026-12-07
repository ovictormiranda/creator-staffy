# 19–22 — Revisão com postado, painel clicável, lixeira e planejamento — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Leva 1 (sem banco): revisão com placar, bolinhas à vista e "Marquei que postei"; painel do Acervo clicável. Leva 2 (uma migração): excluir produto/sessão com lixeira de 30 dias e o card "O que vem a seguir".

**Architecture:** Leva 1 reaproveita o `Postei` e a rota `postar` do Acervo e o estado da URL do Acervo. Leva 2 põe regra de exclusão, restauração e planejamento em funções do banco (uma transação, permissão por papel no banco), com rotas finas `/api/lixeira/[acao]` e `/api/planejamento/[acao]` e dois componentes de gesto sem biblioteca nova (`LinhaArrastavel`, `ListaOrdenavel`).

**Tech Stack:** Next.js 16 / React 19, Vitest + RTL, Supabase Postgres (testes em `supabase/tests`), pointer events.

**Spec:** `docs/superpowers/specs/2026-12-06-19-revisao-postado-design.md`, `…-20-exclusao-lixeira-design.md`, `…-21-planejamento-design.md`, `…-22-painel-clicavel-design.md`

## Global Constraints

- DESIGN.md: só tokens; toque ≥ 44 px abaixo de 1200 px; rótulos de botão são verbos; sem emoji nem exclamação; ghost só para "Cancelar".
- Mentora só vê: nada de excluir, restaurar, marcar postado nem mexer no planejamento (no banco e na tela).
- Confirmação de exclusão: só libera com "excluir" (sem diferenciar maiúsculas, sem espaços nas pontas).
- Lixeira: 30 dias (`DIAS_NA_LIXEIRA` de `lib/lixeira/limpeza.ts`).
- Gestos têm alternativa sem gesto: botão Excluir (lixeira) e "Mover para cima/baixo" pelo teclado (planejamento).
- Migração única da leva 2 (`20261214000100_lixeira_planejamento.sql`), com backup do prod antes; Victor roda o `db push`.
- Testes no VM: `cd app && NODE_PATH=~/rolldown-linux/node_modules npx vitest run <caminhos>`; banco: `cd supabase && npm test`.

## Review Focus

1. Produto na lixeira some de tudo: Estúdio, Produtos, Agenda (seletores), Acervo, avisos de amostra, curadoria e histórico do Staffy, planejamento (teste na Task 4: as consultas usam `deleted_at`, que a exclusão também marca).
2. Restaurar devolve só o que saiu junto (sessão excluída antes continua na lixeira) e restaurar duas vezes não quebra (teste na Task 4).
3. Sessão com edição em andamento não vai para a lixeira, nem pela rota nem pelo banco (teste na Task 4 e 7).
4. Gesto de arrastar não dispara ao rolar a página na vertical nem ao tocar para abrir (teste na Task 6).
5. Planejamento: produto que já fechou o ciclo antes de entrar na lista começa do passo certo; o que fecha o ciclo depois sai sozinho (teste na Task 9).

---

## Leva 1

### Task 1: Revisão — placar, bolinhas à vista e cores

**Files:** `app/src/app/app/sessao/_componentes/revisao/{Revisao.tsx,FileiraVideos.tsx,revisao.css,revisao.test.tsx}`, `app/src/lib/revisao/regras.ts` (contagens)

**Interfaces:**
- Produces: `contagens(videos)` passa a devolver também `postados` (existente: total/aprovados/reprovados/pendentes); `FileiraVideos` recebe `videos: { id; status; postadoEm: string | null }[]`.

- [ ] **Step 1: Testes que falham:** `placar com total, aprovados, reprovados e postados` (texto "Total 3 · Aprovados 2 · Reprovados 0 · Postados 1"); `bolinhas quebram linha (sem fileira rolável)` (nav sem `data-rolavel`, classe `rev-bolinhas-grade`); `aprovado sem postar é lilás e postado é verde com ✓` (classes `rev-aprovado` e `rev-postado`; nome acessível "Vídeo 2, aprovado, falta postar" / "Vídeo 3, postado").
- [ ] **Step 2–4:** FAIL → implementar (o ✓ do postado é um `Icon` decorativo com `aria-hidden`, não texto) → `npx vitest run src/app/app/sessao src/lib/revisao` PASS.
- [ ] **Step 5: Commit** `feat(revisao): placar e bolinhas à vista com cor de postado`

### Task 2: Revisão — "Marquei que postei"

**Files:** `Revisao.tsx`, novo `revisao/BotaoPostei.tsx`, teste; reaproveita `app/app/acervo/_componentes/Postei.tsx` (mover para `app/app/_componentes/Postei.tsx` e atualizar o import do Acervo).

**Interfaces:**
- Consumes: `postar(videoIds: string[], dia: string | null)` de `lib/revisao/cliente`; `Postei` (props atuais).
- Produces: `VideoDaSessao` ganha `postadoEm: string | null` (em `lib/revisao/consultas.ts`, lendo `videos.postado_em`).

- [ ] **Step 1: Testes que falham:** `Marquei que postei fica desabilitado até aprovar, com a dica`; `aprovado: abre a data com hoje e chama postar([id], dia)`; `postado: o botão diz "Postado em 06/12" e permite trocar a data ou desmarcar (postar([id], null))`; `mentora não vê o botão`; `falha ao marcar volta o estado e avisa`.
- [ ] **Step 2–4:** FAIL → implementar (estado otimista como no Acervo) → PASS.
- [ ] **Step 5: Commit** `feat(revisao): marcar que postou com a data`

### Task 3: Painel do Acervo clicável

**Files:** `app/src/app/app/acervo/_componentes/{Painel.tsx,Acervo.tsx,Brutos.tsx,Editados.tsx,acervo.test.tsx}`

**Interfaces:**
- Produces: `Painel` recebe `aoAbrir(destino: { parte: "brutos" | "editados"; filtro: string })`; cada `StatCard` fica dentro de um `<button className="acv-card-botao">` com nome acessível "Ver {rótulo}".
- Destinos: Brutos enviados → `{brutos, ""}`; Vídeos editados, Aprovação e **Produtos** → `{editados, ""}`; Postados → `{editados, "postados"}`; Faltam postar → `{editados, "nao_postados"}`. O período continua o mesmo.
- O nome do produto no cabeçalho de cada grupo de Brutos e Editados vira `<Link href="/app/produtos/{id}">`.

- [ ] **Step 1: Testes que falham:** `cards do painel levam à lista certa no mesmo período` (Postados → parte editados, filtro postados; período mantido na URL); `nome do produto no grupo abre o produto`.
- [ ] **Step 2–4:** FAIL → implementar → `npx vitest run src/app/app/acervo` PASS.
- [ ] **Step 5: Commit** `feat(acervo): números do painel levam às listas`

### Task 4 (checkpoint da leva 1)

- [ ] Suíte completa (3 partes), tsc, eslint, revisão final da leva 1 (subagente) e correções com TDD.
- [ ] **[Victor]** build + push `revisao-lixeira`; Claude confere no preview (390/834/1280); merge na `main`.

## Leva 2

### Task 5: Banco — lixeira e planejamento

**Files:** `supabase/migrations/20261214000100_lixeira_planejamento.sql`, `supabase/tests/120_lixeira.test.sql`, `supabase/tests/121_planejamento.test.sql`, `app/src/lib/supabase/database.types.ts` (tipos à mão para as funções/tabela novas)

**Decisões (para o construtor não adivinhar):**
- `produtos.na_lixeira_em timestamptz`. Excluir marca **`deleted_at` e `na_lixeira_em` com o mesmo instante** no produto e nas sessões dele ainda vivas (assim todas as consultas que já filtram `deleted_at` escondem tudo); restaurar limpa os dois **só onde `na_lixeira_em` é aquele instante**.
- Funções `SECURITY DEFINER`, `search_path=''`, checando papel `dona`/`operador` na creator do item: `public.excluir_produto(p_produto uuid) returns timestamptz`, `public.excluir_sessao(p_sessao uuid) returns timestamptz` (erro `edicao_andando` se houver job `pendente`/`processando`), `public.restaurar(p_tipo text, p_id uuid) returns boolean` (`'produto'|'sessao'`; restaurar sessão cujo produto está na lixeira = erro `produto_na_lixeira`), `public.lixeira(p_creator uuid) returns table(tipo text, id uuid, nome text, excluido_em timestamptz)` (produtos e sessões excluídos diretamente — não as sessões que saíram junto com o produto — dos últimos 30 dias).
- A limpeza (`lib/lixeira/limpeza.ts`) continua achando as sessões por `na_lixeira_em` (conferir que ignorar `deleted_at` não a esconde; ajustar e testar se esconder).
- `public.planejamento (creator_id, produto_id, posicao int, adicionado_em timestamptz default now(), primary key (creator_id, produto_id))`, RLS: membros leem; `dona`/`operador` escrevem. Função `public.ordenar_planejamento(p_creator uuid, p_produtos uuid[])` grava `posicao` = índice; `excluir_produto` remove o produto do planejamento.

- [ ] **Step 1: Testes SQL que falham** (`120`): dona exclui produto → produto e 2 sessões com `deleted_at`; sessão excluída antes continua na lixeira após restaurar o produto; restaurar 2× ok; mentora não exclui nem restaura; sessão com job processando → `edicao_andando`; `lixeira()` lista produto e a sessão excluída direto, não as que foram junto. (`121`): dona adiciona/ordena; mentora só lê; outra creator não vê; excluir produto tira do planejamento.
- [ ] **Step 2–4:** FAIL → migração → `cd supabase && npm test` PASS.
- [ ] **Step 5: Commit** `feat(db): lixeira de produtos e sessões e planejamento`

### Task 6: Gestos e confirmação

**Files:** `app/src/app/app/_componentes/{LinhaArrastavel.tsx,ConfirmarExclusao.tsx,ListaOrdenavel.tsx,gestos.css,gestos.test.tsx}`

**Interfaces:**
- `LinhaArrastavel({ children, acao: { rotulo: string; icone: IconName; aoAcionar(): void }, desabilitada?: boolean })`: arrastar para a esquerda revela a ação atrás; soltar além de 40% da largura (ou tocar na ação revelada) chama `aoAcionar`; movimento mais vertical que horizontal nos primeiros 10 px cancela o gesto (rolagem); toque sem arrastar passa para o filho.
- `ConfirmarExclusao({ aberto, titulo, texto, aoConfirmar, aoFechar })`: modal com o campo "Digite excluir para confirmar"; botão Excluir (`variant="danger"` se existir no DS, senão `primary` com classe de perigo) só habilita com `"excluir"`.
- `ListaOrdenavel<T>({ itens, chave(t), render(t, i), aoReordenar(ids) })`: alça "Arrastar para reordenar" (pointer) e, no foco da alça, setas ↑/↓ movem; anuncia a nova posição (`aria-live`).

- [ ] **Step 1: Testes que falham:** `arrastar 60% para a esquerda aciona; 20% volta`; `arrastar na vertical não aciona`; `tocar abre o item`; `confirmação só libera com "excluir" (com maiúscula e espaço também)`; `reordenar pelo teclado chama aoReordenar com a nova ordem`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Commit** `feat(app): arrastar para excluir, confirmar digitando e lista ordenável`

### Task 7: Excluir nas telas

**Files:** `lib/lixeira/rotas.ts` (+ deps, teste), `app/api/lixeira/[acao]/route.ts`; `ProdutosCliente` (lista), `PaginaProduto` (botão Excluir), `CuradoriaEstudio` + `FolhaEtapa` (sessões); testes.

**Interfaces:**
- `POST /api/lixeira/excluir {tipo: "produto"|"sessao", id}` → 200 `{ok}` | 409 `{erro: "edicao_andando"}` | 403/404; `POST /api/lixeira/restaurar {tipo, id}` → 200 | 409 `produto_na_lixeira`. Mesmo padrão de origem/sessão das rotas atuais.
- Depois de excluir: some da lista na hora (otimista) e `router.refresh()`; na página do produto, volta para `/app/produtos`; aviso "Foi para a lixeira." com ação "Desfazer" (restaura).

- [ ] **Step 1: Testes que falham:** rota (papel, origem, 409 andando); `arrastar produto e confirmar exclui e mostra Desfazer`; `sessão em edição: lixeira apagada com "Espere a edição terminar"`; `botão Excluir na página do produto`; `mentora sem gesto nem botão`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Commit** `feat(app): excluir produtos e gravações para a lixeira`

### Task 8: Mais › Lixeira

**Files:** `app/app/mais/lixeira/page.tsx`, `_componentes/Lixeira.tsx` + teste; card "Lixeira" no Mais (ao lado de Espaço); `secaoAtiva` marca Mais.

- [ ] **Step 1: Testes que falham:** `lista com "excluído há 3 dias · some em 27 dias" e Restaurar`; `restaurar tira da lista`; `vazia: "Nada na lixeira."`; `aba Mais ativa em /app/mais/lixeira`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Commit** `feat(app): lixeira no Mais com restaurar`

### Task 9: "O que vem a seguir"

**Files:** `lib/planejamento/{passo.ts,rotas.ts,deps.ts}` + testes; `app/api/planejamento/[acao]/route.ts`; `app/app/_componentes/{Planejamento.tsx,SeletorProdutos.tsx}` + teste; `HojeCliente` (card abaixo de "Seu dia"); consulta em `lib/estudio/consultas.ts`.

**Interfaces:**
- `proximoPasso(p: { temRoteiro: boolean }, sessoes: ResumoSessao[], adicionadoEm: string): { passo: "curadoria" | "gravar" | "enviar" | "editando" | "revisar" | "concluido"; sessaoId?: string }` — usa só sessões do produto, fora da lixeira, criadas depois de `adicionadoEm` (a mais recente); `etapaDaSessao` decide: curadoria/sem sessão → `curadoria` se sem roteiro, senão `gravar`; gravação com status `bruto` → `enviar`, outro status de gravação → `gravar` (continua a sessão); edição → `editando`; revisão → `revisar`; finalizado → `concluido`.
- Rótulos: Fazer curadoria → `/app/produtos/{id}#curadoria`; Iniciar gravação → cria/abre sessão como o "Gravar" de hoje; Enviar para edição / Iniciar revisão → `/app/sessao/{sessaoId}`; `editando` → selo "Em edição".
- `concluido` não aparece; a consulta do Estúdio apaga essas linhas do planejamento (rota `limpar` chamada pelo servidor ao montar).
- `POST /api/planejamento/adicionar {produtoIds: uuid[]}` (entra no fim, ignora repetidos), `/remover {produtoId}`, `/ordenar {produtoIds}`.

- [ ] **Step 1: Testes que falham:** `proximoPasso` para cada passo, `produto já gravado antes de entrar começa em gravar`, `sessão na lixeira não conta`; seletor: `busca filtra; tocar pergunta "Adicionar “X” ao planejamento?"`, `marcar 3 mostra "Adicionar 3 ao planejamento"`, `quem já está na lista vem marcado e desabilitado`; card: `vazio mostra Adicionar produtos`, `arrastar para a esquerda remove`, `reordenar chama ordenar`, `botão certo por passo`, `mentora só vê`.
- [ ] **Step 2–4:** FAIL → implementar → `npx vitest run src/lib/planejamento src/app/app/_componentes` PASS.
- [ ] **Step 5: Commit** `feat(app): planejamento "O que vem a seguir" no Estúdio`

### Task 10: Conferência e entrega da leva 2

- [ ] Suíte completa, tsc, eslint, `supabase npm test`, revisão final (subagente) e uma passada de correções.
- [ ] **[Victor]** build + push; `db push` no staging; Claude confere no preview (gesto no 390, teclado no 1280, lixeira, planejamento).
- [ ] **[Victor, com aprovação]** backup do prod, `db push` em prod, merge na `main`.
