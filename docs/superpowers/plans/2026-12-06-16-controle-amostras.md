# 16 — Controle de amostras Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada produto diz a situação da amostra (recebi + data / ainda não recebi / antigo); o app conta os 14 dias,
avisa no celular com 5, 3 e 0 dias, aceita "Postei vídeo"/"Fiz live" (e o vídeo marcado como postado no app) e mostra
um filtro "Amostras" ordenado pelo vencimento.

**Architecture:** Migração em `amostras` (+ `amostra_entregas`, `privado.avisos_amostra` e funções SQL); uma função
pura `lib/produtos/amostras.ts` calcula situação, dias e ordem para lista e página; uma rota `/api/produtos/amostra`
grava; `lib/avisos/amostras.ts` manda os alertas pelo disparo de cada minuto que já existe.

**Tech Stack:** Next.js 16, React 19, Supabase (Postgres, RLS, funções SQL), Zod 4, Vitest + Testing Library,
testes SQL em `supabase/tests` (Postgres embutido), web-push, Taste Skill.

**Spec:** `docs/superpowers/specs/2026-12-06-16-controle-amostras-design.md`

## Global Constraints

- `PRAZO_PADRAO = 14` dias corridos; vence em `recebido_em + prazo_dias`; dias contados em America/Sao_Paulo
  (`hojeLocal`, `somarDias` de `lib/agenda/tempo.ts`).
- Marcos de alerta `5 | 3 | 0`, a partir das 10h locais do dia, uma vez cada (PK `(amostra_id, marco)`); destinatários
  = membros `dona` e `operador` da creator.
- Cumpre: entrega manual (`video|live`, `feito_em ≥ recebido_em`, `deleted_at IS NULL`) **ou** vídeo com
  `postado_em` (dia local ≥ `recebido_em`) de sessão do produto. Antes do recebimento não conta.
- `controle`: `'prazo' | 'aguardando' | 'antigo'`. Backfill: `tenho`→`antigo`, `pedi`→`aguardando`, `quero`→`antigo`
  (fora do filtro). "Recebi" grava `status='tenho'`; "Ainda não recebi" grava `status='pedi'`; "Produto antigo" grava
  `status='tenho'`. Uma linha ativa por produto (índice único parcial).
- Backup completo antes da migração; staging antes de prod; Victor roda `supabase db push --remote`, push e deploy;
  `npm run build` no Mac antes do push.
- Toda tela nova passa por staging + Taste Skill em 390/834/1280, claro e escuro, antes do merge.
- Listas leem com `lerTudo` (limite de 1000 linhas do PostgREST).
- Testes: `cd app && NODE_PATH=~/rolldown-linux/node_modules npx vitest run <arq>` (VM); `cd supabase && npm test`.

## Review Focus

1. Recebimento em data futura ou vazia ao marcar "Recebi" → recusado com mensagem, nada gravado →
   `test: definir_amostra recusa data futura e vazia` (Task 1) e `rota recusa recebidoEm no futuro` (Task 3).
2. Virada de dia perto da meia-noite (UTC já é amanhã, Brasília ainda hoje) → "faltam N" e o marco usam o dia de
   Brasília → `situacaoAmostra usa o dia de Brasília às 23h30` (Task 2) e `avisos_amostra_pendentes às 02h UTC` (Task 1).
3. Duas abas/aparelhos tocando "Postei vídeo" ao mesmo tempo → duas entregas não quebram nada; situação continua
   "cumprido" e o alerta não sai → coberto por `cumprido com duas entregas` (Task 2).
4. Produto antigo sem linha em `amostras` (criado antes do 16) → página mostra "Produto antigo" e escolher uma
   situação cria a linha → `definir_amostra cria a linha que não existe` (Task 1).
5. Operador (Victor) marcando em nome dela → permitido como hoje (escrita por papel); visitante sem escrita → 403 →
   `definir_amostra sem permissão falha` (Task 1).

---

### Task 1: Migração e funções SQL

**Files:**
- Create: `supabase/migrations/20261212000100_amostras_prazo.sql`
- Create: `supabase/tests/100_amostras_prazo.test.sql`
- Modify: `app/src/lib/supabase/database.types.ts` (tipos das colunas/tabela/funções novas, à mão no padrão do arquivo)

**Interfaces — Produces:**
- `amostras.controle text NOT NULL DEFAULT 'antigo' CHECK (...)`, `amostras.recebido_em date`,
  `amostras.prazo_dias int NOT NULL DEFAULT 14`; CHECK `controle <> 'prazo' OR recebido_em IS NOT NULL`;
  `CREATE UNIQUE INDEX amostras_um_por_produto ON amostras (creator_id, produto_id) WHERE deleted_at IS NULL`
  (antes, se houver duplicata ativa, mantém a mais nova e marca as outras `deleted_at = now()`).
- `public.amostra_entregas (id uuid pk, creator_id, produto_id, tipo text CHECK (tipo IN ('video','live')),
  feito_em date NOT NULL, criado_por uuid DEFAULT auth.uid(), created_at, deleted_at)`, FK `(creator_id, produto_id)`,
  RLS: leitura por `privado.minhas_creators()`, insert/update por `privado.minhas_creators_escrita()` (mesmo padrão
  de `amostras`); GRANT SELECT, INSERT, UPDATE (deleted_at) TO authenticated.
- `public.definir_amostra(p_produto uuid, p_controle text, p_recebido date DEFAULT NULL) RETURNS void` — SECURITY
  INVOKER; upsert da linha ativa; `prazo` exige data ≤ hoje (Brasília) → senão `RAISE EXCEPTION 'data inválida'
  USING ERRCODE = '22023'`; grava `status` conforme Global Constraints.
- `privado.avisos_amostra (amostra_id uuid REFERENCES amostras, marco int CHECK (marco IN (5,3,0)), enviado_em
  timestamptz DEFAULT now(), PRIMARY KEY (amostra_id, marco))`.
- `public.avisos_amostra_pendentes(p_agora timestamptz DEFAULT now()) RETURNS TABLE (amostra_id uuid, produto_id
  uuid, produto text, marco int, vence_em date, destinatarios uuid[])` — SECURITY DEFINER, só `service_role`;
  devolve marcos devidos hoje (Brasília), hora local ≥ 10, não cumpridos, sem registro.
- `public.marcar_aviso_amostra(p_amostra uuid, p_marco int) RETURNS boolean` — `INSERT … ON CONFLICT DO NOTHING`,
  true só na primeira vez; só `service_role`.

- [ ] **Step 1: Backup** — Victor roda o backup completo de prod (mesmo script de `dados/backup-prod-2026-12-05`) e
  confirma a pasta nova antes de qualquer `db push`.
- [ ] **Step 2: Write the failing test** `supabase/tests/100_amostras_prazo.test.sql` (padrão de `98_nivel`):
  - backfill: linhas `tenho/pedi/quero` criadas antes → `antigo/aguardando/antigo`;
  - `definir_amostra cria a linha que não existe` (produto sem amostra → linha `prazo` com a data);
  - `definir_amostra recusa data futura e vazia` (`testes.falha` não nulo para `prazo` + amanhã e `prazo` + NULL);
  - `definir_amostra sem permissão falha` (usuário de outra creator);
  - pendentes: recebido 10 dias atrás às 13h UTC (10h local) → marco 3? não: vence em 4 → nada; recebido 9 dias
    atrás → marco 5; recebido 11 dias atrás → marco 3; recebido 14 dias atrás → marco 0; às 12h UTC (9h local) →
    nada; `avisos_amostra_pendentes às 02h UTC` usa o dia de Brasília (dia anterior);
  - cumprida por entrega `video` com `feito_em = recebido_em` → nada; entrega com data anterior → ainda devida;
    vídeo `postado_em` de sessão do produto → nada; entrega com `deleted_at` → devida;
  - `marcar_aviso_amostra` → true, depois false; o marco some dos pendentes;
  - `controle = 'antigo'` e `'aguardando'` nunca aparecem.
- [ ] **Step 3: Run** `cd supabase && npm test` → FAIL (`function definir_amostra does not exist`).
- [ ] **Step 4: Implement** a migração.
- [ ] **Step 5: Run** `cd supabase && npm test` → PASS.
- [ ] **Step 6: Commit** — `feat(db): prazo das amostras, entregas e avisos`

### Task 2: Situação da amostra (função pura)

**Files:** Create `app/src/lib/produtos/amostras.ts`, `app/src/lib/produtos/amostras.test.ts`

**Interfaces — Produces:**
```ts
export const PRAZO_PADRAO = 14;
export type Controle = "prazo" | "aguardando" | "antigo";
export interface AmostraBase { produtoId: string; controle: Controle; recebidoEm: string | null; prazoDias: number }
export interface Entrega { id: string; tipo: "video" | "live"; feitoEm: string; origem: "manual" | "app" }
export type EstadoAmostra = "vencido" | "contando" | "aguardando" | "cumprido" | "cumprido_atraso" | "antigo";
export interface SituacaoAmostra {
  estado: EstadoAmostra; venceEm: string | null; faltam: number | null; // faltam: dias até vencer (0 = hoje, <0 vencido)
  primeira: Entrega | null; diasAteCumprir: number | null;
  tom: "vermelho" | "laranja" | "amarelo" | "neutro";
  rotulo: string; // "faltam 2 dias · 20/12", "último dia", "venceu há 1 dia", "ainda não recebi",
                  // "vídeo em 04/12 (3 dias)", "live em 18/12 · 13 dias", "vídeo em 22/12 · 16 dias, com atraso", "antigo"
}
export function situacaoAmostra(a: AmostraBase | null, entregas: Entrega[], hoje: string): SituacaoAmostra;
export function ordemAmostras(xs: { situacao: SituacaoAmostra; nome: string }[]): number[]; // índices na ordem da spec
```
Entregas com `feitoEm < recebidoEm` são ignoradas; `tom`: vencido vermelho, `faltam ≤ 3` laranja, `≤ 5` amarelo.
Ordem: vencido (mais atrasado primeiro) → contando (menor `faltam`) → aguardando → cumprido/atraso (mais recente
primeiro) → antigo (nome).

- [ ] **Step 1: Write the failing tests** — `recebeu 06/12 vence 20/12` (`hoje 2026-12-18` → `faltam 2`, laranja,
  "faltam 2 dias · 20/12"); `último dia` (`hoje = vence` → `faltam 0`, "último dia", laranja); `vencido`
  (`hoje 2026-12-21` → "venceu há 1 dia", vermelho); `cumprido` (entrega 09/12 → "vídeo em 09/12 (3 dias)");
  `cumprido com duas entregas` (vale a primeira); `cumprido_atraso` (entrega 22/12 → "…16 dias, com atraso");
  `entrega antes do recebimento não conta`; `sem linha = antigo`; `aguardando`; `situacaoAmostra usa o dia de
  Brasília às 23h30` (chama com `hojeLocal(new Date("2026-12-19T02:30:00Z"))` → `hoje 2026-12-18`); `ordemAmostras`
  com um de cada estado → ordem da spec.
- [ ] **Step 2: Run** `npx vitest run src/lib/produtos/amostras.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — `feat(app): situação e prazo da amostra`

### Task 3: Leitura e rota de gravação

**Files:**
- Modify: `app/src/lib/produtos/consultas.ts` (ler `controle, recebido_em, prazo_dias`, `amostra_entregas` e vídeos
  postados com o `produto_id` da sessão, tudo por `lerTudo`), `app/src/lib/estudio/consultas.ts` se for o leitor comum
- Create: `app/src/lib/produtos/amostraRota.ts` + `amostraRota.test.ts`, `app/src/app/api/produtos/amostra/route.ts`

**Interfaces:**
- Consumes: `AmostraBase`, `Entrega` (Task 2); `definir_amostra` (Task 1).
- Produces: nas consultas, `amostras: AmostraBase[]` e `entregas: Record<produtoId, Entrega[]>` (manuais + "app" com
  `feitoEm` = dia local de `postado_em`); `POST /api/produtos/amostra` com corpo Zod discriminado por `acao`:
  `{acao:"definir", produtoId, controle, recebidoEm?}` → `rpc definir_amostra`; `{acao:"entregar", produtoId,
  tipo, feitoEm}` → insert; `{acao:"desfazer", entregaId}` → `deleted_at = now()`. Erros: 400 corpo/data inválida
  (data futura: `{erro:"data_invalida"}`), 403 sem escrita, 404 produto, 500 interno — mesmo `quem(deps)` e `json()`
  de `lib/preparacao/montagem.ts`.

- [ ] **Step 1: Write the failing tests** (`amostraRota.test.ts`, deps falsos como `acoes.test.ts`): `definir prazo
  chama a função com a data`; `rota recusa recebidoEm no futuro` (400 `data_invalida`, nada chamado);
  `entregar grava tipo e data`; `desfazer marca deleted_at`; `sem escrita = 403`; `corpo inválido = 400`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** consultas + rota.
- [ ] **Step 4: Run** `npx vitest run src/lib/produtos` → PASS.
- [ ] **Step 5: Commit** — `feat(app): gravar situação e entregas da amostra`

### Task 4: Situação ao criar o produto

**Files:** Modify `app/src/app/app/sessao/_componentes/ProdutoNovo.tsx` (+ css do componente),
`app/src/lib/preparacao/montagem.ts` (esquema `novo` ganha `amostra: {controle, recebidoEm?}` obrigatório),
`app/src/lib/preparacao/deps.ts:190-198` (insert com `controle`, `recebido_em`, `status` conforme Constraints);
Test `produtoNovo.test.tsx`, `montagem` test existente.

- [ ] **Step 1: Write the failing tests:** `produto novo pede a situação da amostra` (três opções: "Recebi",
  "Ainda não recebi", "Produto antigo"; "Recebi" mostra data com hoje; criar sem escolher fica desabilitado);
  `criar com Recebi manda controle prazo e a data`; montagem: `produto novo grava a amostra pedida` e
  `recebidoEm no futuro = 400`.
- [ ] **Step 2: Run** `npx vitest run src/app/app/sessao src/lib/preparacao` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — `feat(app): situação da amostra ao criar o produto`

### Task 5: Seção "Amostra" na página do produto

**Files:** Create `app/src/app/app/produtos/[id]/_componentes/SecaoAmostra.tsx`; Modify `PaginaProduto.tsx`,
`app/src/lib/produtos/pagina.ts` (`PaginaProduto.amostra: SituacaoAmostra & {controle, recebidoEm, entregas}`),
`produto.css`; Test `pagina.test.tsx`.

Mostra situação com `rotulo`/`tom`; troca de situação (3 opções, data); botões "Postei vídeo" e "Fiz live" (data
editável, vem com hoje) só com `controle='prazo'`; histórico de entregas (as do app sem "desfazer"); só lê sem
permissão de escrita. Recarrega com `router.refresh()` depois de gravar.

- [ ] **Step 1: Write the failing tests:** `mostra faltam 2 dias em laranja`; `Postei vídeo manda entregar com
  hoje`; `entrega do app aparece sem desfazer`; `antigo sem botões de entrega`; `sem escrita não mostra botões`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npx vitest run src/app/app/produtos` → PASS.
- [ ] **Step 5: Commit** — `feat(app): seção Amostra na página do produto`

### Task 6: Filtro "Amostras" na aba Produtos

**Files:** Modify `app/src/lib/produtos/etapas.ts` (`FiltroProduto` ganha `"amostras"`), `lista.ts`
(`ProdutoDaLista.amostra?: SituacaoAmostra`; produto `aguardando` entra na lista mesmo sem sessão),
`ProdutosCliente.tsx` (no filtro "amostras": `ordemAmostras`, selo = `rotulo` com o `tom`; `quero` fica fora),
`CartaoProduto.tsx`, `produtos.css`; Test `lista.test.ts`, `produtos.test.tsx`.

- [ ] **Step 1: Write the failing tests:** `filtro Amostras ordena vencido, contando, aguardando, cumprido, antigo`;
  `produto aguardando sem sessão aparece`; `contagem do filtro Amostras` em `contarFiltros`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `npx vitest run src/lib/produtos
  src/app/app/produtos` → PASS.
- [ ] **Step 5: Commit** — `feat(app): filtro Amostras pelo vencimento`

### Task 7: Alertas no celular

**Files:** Create `app/src/lib/avisos/amostras.ts` + `amostras.test.ts`; Modify `app/src/lib/avisos/deps.ts`
(`disparar()` soma `dispararAmostras` às contagens de `disparar` e `dispararJobs`).

**Interfaces:**
- `export function mensagemDaAmostra(a: { produto: string; produtoId: string; marco: 5 | 3 | 0; venceEm: string }): Mensagem`
  — 5/3: título `Faltam ${marco} dias: ${produto}`, corpo `Poste o vídeo ou faça a live até ${dd/mm}.`; 0: título
  `Último dia: ${produto}`, corpo `Hoje é o último dia para o vídeo ou a live.`; url `/app/produtos/${produtoId}`.
- `export async function dispararAmostras(deps: DepsAvisoAmostra): Promise<{ avisos: number; enviados: number }>`
  com `DepsAvisoAmostra = { pendentes(); marcar(amostraId, marco): Promise<boolean>; inscricoes; enviar; desativar; log }`
  (mesmo formato de `dispararJobs`: marca antes de enviar; 404/410 desativa a inscrição).

- [ ] **Step 1: Write the failing tests:** `mensagens dos três marcos`; `marca antes e sai uma vez` (marcar false →
  nada enviado); `manda para todos os destinatários`; `inscrição 410 é desativada`.
- [ ] **Step 2: Run** `npx vitest run src/lib/avisos` → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — `feat(app): alertas de prazo das amostras`

### Task 8: Staging, Taste e conferência final

- [ ] **Step 1:** `cd app && npm run check && npm run build` (Mac) e `make db-test` → tudo verde.
- [ ] **Step 2:** Victor: push do branch, `supabase db push --remote` em **staging**; preview da Vercel no ar.
- [ ] **Step 3: Taste Skill** no preview, 390/834/1280, claro e escuro: criar produto (3 situações) → página do
  produto (Recebi, Postei vídeo, Fiz live, desfazer) → aba Produtos, filtro Amostras com um de cada estado. Corrigir
  até limpo (texto dentro dos botões, contraste dos tons, toque ≥ 44 px). Cada correção com teste quando houver
  comportamento; commit `fix(app): conferência visual das amostras`.
- [ ] **Step 4:** alerta de verdade em staging: amostra de teste recebida há 9 dias → push "Faltam 5 dias" chega
  no celular depois das 10h; apagar a amostra de teste.
