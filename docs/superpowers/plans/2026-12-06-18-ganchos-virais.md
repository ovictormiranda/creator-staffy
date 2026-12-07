# 18 — Curadoria com ganchos virais — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A curadoria do Staffy passa a ser escrita pelo Claude em duas etapas (redator + crítico), guiada por um playbook de tipos de gancho e por 479 ganchos reais com views, sem repetir o que a Vanessa já recebeu.

**Architecture:** Um módulo novo `app/src/lib/curadoria/` (playbook, escolha de exemplos, variedade, prompts, orquestrador `gerarCuradoria`) é usado pelas três entradas de IA: a curadoria em segundo plano (`lib/produtos/curadoriaIa.ts`), a rota antiga `/api/ia/roteiro` e o "Reescrever com o Staffy" de gancho (`lib/ia/rotas.ts`). O banco de ganchos entra por migração de dados em `referencias` (tipo `exemplo`, global), gerada da planilha por um script Python.

**Tech Stack:** Next.js 16 / TypeScript, zod, Vitest; Supabase Postgres (testes SQL em `supabase/tests`); Anthropic Messages API via `lib/ia/claude.ts`; Python 3 + openpyxl (só o gerador da migração).

**Spec:** `docs/superpowers/specs/2026-12-06-18-ganchos-virais-design.md`

## Global Constraints

- Segredos só em env do Vercel / `_secrets/credentials.env`; prompts montados só no servidor; nada de chave no chat.
- Nunca usar a conta TikTok da Vanessa; nada de coleta neste plano.
- Pasta `creatoros` é só leitura (o gerador lê a planilha de lá, não escreve).
- Backup completo antes de `db push` em prod; Victor roda `supabase db push`, scripts com chaves e o deploy.
- Ganchos: fala ≤ ~20 palavras; headline ≤ 8 palavras, complementa a fala; ação no 1º segundo; ≤ 2 por tipo (sobe para 3 só se não fechar 16); ≥ 6 tipos; ≤ 3 "referência"; ≤ 2 com as mesmas 2 primeiras palavras.
- Proibido: inventar preço/desconto/resultado/estoque (desconhecido → `[colchetes]`), citar outra marca, promessa de saúde/corpo, emoji na fala.
- O prompt não pede mais `curtos` (fica `curtos: []`).
- Tempos: redator 75 s / 12.000 tokens; crítico 30 s / 4.000 tokens; rota antiga 45 s (uma chamada, 20 ganchos, sem crítico).
- Testes no VM: `cd app && NODE_PATH=~/rolldown-linux/node_modules npx vitest run <caminhos>`; banco: `cd supabase && npm test`.

## Review Focus

1. O redator devolve `tipo` com grafia diferente do playbook ("Preço", "ancora de preço") → casa com o tipo do playbook pelo nome normalizado/prefixo; desconhecido vira tipo próprio e conta na mistura (teste na Task 3).
2. O crítico devolve índice fora da faixa, repetido ou texto vazio → ignorado; a seleção completa pela ordem do redator (teste na Task 5).
3. Produto sem fotos e sem descrição → prompt continua válido e pede `[colchetes]` (teste na Task 4).
4. Nicho sem banco (Casa, Livros) ou banco vazio → exemplos de Outro e depois dos demais; zero exemplos não quebra (teste na Task 2).
5. Primeira curadoria dela (histórico vazio) e histórico enorme → funciona sem histórico; corta em 60 frases, mais recentes primeiro (teste na Task 5).

---

### Task 1: Banco de ganchos no Supabase

**Files:**
- Create: `app/scripts/gerar-banco-ganchos.py`, `supabase/migrations/20261213000100_banco_ganchos.sql` (gerado), `supabase/tests/110_banco_ganchos.test.sql`
- Modify: `app/src/lib/preparacao/tipos.ts` (tipo do exemplo), `app/src/lib/preparacao/consultas.ts:21-49` (`curadoria()` junta global + creator)
- Test: `app/src/lib/preparacao/consultas.test.ts` (criar se não existir, com o mock de supabase usado em `lib/produtos/consultas.test.ts`)

**Interfaces:**
- Produces: `export interface Exemplo { t: string; g: string; h?: string; v?: number; c?: string; l?: string }` em `tipos.ts`; `Curadoria.exemplos: Exemplo[]`. `curadoria(creatorId, nicho)` devolve os exemplos globais do nicho seguidos dos da creator, sem repetir `g` (comparação por `normalizar` simples: minúsculas, sem acento, espaços colapsados), e `exemplosDeTodos: Exemplo[]` (todos os nichos, globais) — novo campo em `Curadoria` para o fallback de nicho.

- [ ] **Step 1: Gerador.** `python3 app/scripts/gerar-banco-ganchos.py <xlsx> <saida.sql>` lê a aba "Banco de ganchos" (colunas Nicho, Tipo, Headline, Gancho falado, Views, Creator, Produto, Vídeo), mapeia nicho (Moda/acessórios→Moda, Beleza/maquiagem→Beleza, Fitness→Fitness, Outros→Outro; outro valor → Outro), monta itens `{t, g, h?, v, c, l}` ordenados por `v` desc, sem repetir `g` normalizado, e escreve um SQL que, por nicho: se existe `referencias(tipo='exemplo', chave=<nicho>, creator_id null, deleted_at null)`, faz `dados = dados || <itens cujo g não está em dados>`; senão insere a linha. Idempotente (rodar duas vezes não duplica). Rodar com `../creatoros/curadoria/inspiracoes/inspiracoes_creators.xlsx` e commitar o `.sql` gerado.
- [ ] **Step 2: Teste SQL que falha** `110_banco_ganchos.test.sql`: semeia `referencias` exemplo Moda global com 2 itens antigos (um deles igual a um da planilha), aplica a migração, confere: os 2 antigos continuam nas posições 0 e 1; nenhum `g` repetido; Moda/Beleza/Fitness/Outro têm itens com `v > 0`; total global de itens novos = número de linhas únicas da planilha; reaplicar o bloco não muda a contagem.
- [ ] **Step 3:** `cd supabase && npm test` → FAIL antes de a migração existir; PASS depois.
- [ ] **Step 4: Teste TS que falha** `curadoria junta exemplos globais e da creator sem repetir` e `curadoria devolve exemplosDeTodos de todos os nichos`.
- [ ] **Step 5:** implementar em `consultas.ts`; `npx vitest run src/lib/preparacao` PASS.
- [ ] **Step 6: Commit** `feat(curadoria): banco de 479 ganchos reais com views`

### Task 2: Playbook e escolha de exemplos

**Files:**
- Create: `app/src/lib/curadoria/playbook.ts`, `app/src/lib/curadoria/exemplos.ts`, testes `playbook.test.ts`, `exemplos.test.ts`

**Interfaces:**
- Produces: `TIPOS: readonly { nome: string; mediana: number; formula: string }[]` (os 11 tipos da tabela da spec, nesta ordem, nomes idênticos aos da planilha); `CLICHES: readonly string[]`; `tipoDoPlaybook(t: string): string` (casa por nome normalizado ou prefixo; senão devolve `t` aparado); `textoPlaybook(): string` (tipos + fórmulas + regras da spec + clichês, em PT-BR).
- Produces: `escolherExemplos(nicho: string, c: Pick<Curadoria, "exemplos" | "exemplosDeTodos">, semente: string, opts?: { porTipo?: number; total?: number }): Exemplo[]` — padrão 2 por tipo, até 24; por tipo, sorteia sem repetição entre os 8 de maior `v` do nicho (peso = `v`, itens sem `v` pesam como a mediana do tipo); faltando no nicho, usa Outro e depois `exemplosDeTodos`; RNG determinístico pela semente (ex.: mulberry32 do hash da semente).

- [ ] **Step 1: Testes que falham:** `tipoDoPlaybook casa grafias` ("ancora de preço" → "Âncora/choque de preço"; "Dor" → "Dor/corpo específico"; "xyz" → "xyz"); `textoPlaybook tem os 11 tipos e os clichês`; `mesma semente, mesmos exemplos; sementes diferentes mudam o conjunto` (com 30 exemplos por tipo); `no máximo 2 por tipo e 24 no total`; `nicho Casa sem banco usa Outro e depois os outros nichos`; `sem nenhum exemplo devolve []`.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** `npx vitest run src/lib/curadoria` PASS.
- [ ] **Step 5: Commit** `feat(curadoria): playbook de tipos de gancho e exemplos que giram`

### Task 3: Variedade e seleção dos 16

**Files:**
- Create: `app/src/lib/curadoria/variedade.ts`, `variedade.test.ts`

**Interfaces:**
- Produces: `normalizar(t: string): string`; `parecido(a: string, b: string): boolean` (verdadeiro se Jaccard das palavras ≥ 3 letras ≥ 0,6 ou as 5 primeiras palavras normalizadas iguais); `abertura(t: string): string` (2 primeiras palavras normalizadas).
- Produces: `interface Candidato { tipo: string; texto: string; headline: string; acao: string; base?: number; nota?: number }` e `selecionar(cands: Candidato[], ctx: { historico: string[]; banco: string[]; alvo?: number }): { escolhidos: Candidato[]; resto: Candidato[] }` — percorre na ordem dada (já ordenada pela nota); manda para `resto` quem é `parecido` com algo do `historico`, ou com algo do `banco` sem ter `base`, ou com um já escolhido; respeita ≤ 2 por tipo (via `tipoDoPlaybook`), ≤ 2 por `abertura`, ≤ 3 com `base`; se não fechar `alvo` (16), repete a passada sobre o `resto` com 3 por tipo; `resto` sai na ordem original.

- [ ] **Step 1: Testes que falham:** `parecido pega paráfrase e ignora frases diferentes`; `máximo 2 por tipo, sobe para 3 quando não fecha 16`; `corta parecido com o histórico dela`; `corta parecido com o banco, menos quando é referência (base)`; `no máximo 3 referências`; `no máximo 2 com a mesma abertura`; `tipos com grafia diferente contam como o mesmo tipo do playbook`; `resto mantém a ordem`.
- [ ] **Step 2–4:** FAIL → implementar → `npx vitest run src/lib/curadoria` PASS.
- [ ] **Step 5: Commit** `feat(curadoria): seleção com mistura de tipos e sem repetição`

### Task 4: Prompts e formatos de resposta

**Files:**
- Create: `app/src/lib/curadoria/prompts.ts`, `prompts.test.ts`

**Interfaces:**
- Consumes: `textoPlaybook`, `Exemplo`, `temTamanhos` (`lib/preparacao/produtos`).
- Produces: `interface EntradaRedator { nome: string; nicho: string; descricao?: string; fotos: number; exemplos: Exemplo[]; historico: string[]; edicoes: { antes: string; depois: string }[]; ganchos: number }`; `promptRedator(e: EntradaRedator): string`; `respostaRedator` (zod): `{ nome?: string; substantivo?: string; angulos: string[]; contexto?: string[]; ganchos: { tipo, texto, headline, acao, base?: number }[]; modulos: string[]; ctas: string[] }` (campos de texto aparados; `base` = índice do exemplo adaptado, opcional).
- Produces: `promptCritico(e: { nome: string; angulos: string[]; ganchos: Candidato[]; historico: string[] }): string`; `respostaCritico` (zod): `{ ganchos: { i: number; nota: number; texto?: string; headline?: string }[] }`.
- Produces: `promptGanchoUnico(e: { nome: string; nicho: string; contexto: string[]; atuais: string[]; historico: string[]; exemplos: Exemplo[]; edicoes: {antes:string;depois:string}[]; tiposFaltando: string[] }): string` (pede UM gancho de um dos `tiposFaltando`, JSON `{"tipo","texto","headline","acao"}`).

- [ ] **Step 1: Testes que falham:** `redator leva playbook, exemplos numerados, histórico, edições e pede N ganchos`; `redator não pede curtos`; `redator sem fotos nem descrição pede [colchetes]` (Review Focus 3); `redator em Moda manda não incluir tamanhos nos módulos`; `redator limita histórico a 60 frases`; `crítico leva os ganchos numerados e o histórico e pede notas`; `gancho único pede um dos tipos que faltam e não repete atuais nem histórico`; `respostaRedator aceita JSON válido e descarta gancho sem texto`; `respostaCritico aceita i/nota e ignora campos extras`.
- [ ] **Step 2–4:** FAIL → implementar (texto do prompt fica com o construtor, dentro das regras da spec) → PASS.
- [ ] **Step 5: Commit** `feat(curadoria): prompts do redator, do crítico e do gancho único`

### Task 5: Orquestrador `gerarCuradoria`

**Files:**
- Create: `app/src/lib/curadoria/gerar.ts`, `gerar.test.ts`, `app/src/lib/curadoria/historico.ts`, `historico.test.ts`
- Modify: `app/src/lib/preparacao/roteiro.ts:51-75` (`juntarRoteiroIa` aceita extras; completa com banco só se < 16)

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces: `historicoDeRoteiros(conteudos: RoteiroProduto[], max = 60): string[]` (ganchos, depois módulos e CTAs de cada roteiro, mais recente primeiro, sem repetir, corta em `max`).
- Produces: `juntarRoteiroIa(json, produto, c, extras?: { ganchosAlt?: ItemGancho[]; ctasAlt?: string[] }): RoteiroProduto` — `ganchosAlt` entra na frente dos do banco; `ctas_alt` = `extras.ctasAlt ?? c.ctax`; completa ganchos com o banco só se a IA trouxe menos de 16; `curtos: []`.
- Produces: `interface DepsGerar { chamar(modelo: string, prompt: string, limiteMs: number, maxTokens: number, imagens: ImagemIa[]): Promise<string>; modelo: string; log: Pick<Logger, "warn" | "info"> }`; `gerarCuradoria(e: { produto: { id: string; nome: string; nicho: string }; descricao?: string; imagens: ImagemIa[]; curadoria: Curadoria; historico: string[]; edicoes: {antes:string;depois:string}[]; comCritico: boolean; ganchos: number; limiteRedatorMs: number }, deps: DepsGerar): Promise<{ conteudo: RoteiroProduto; critico: "ok" | "falhou" | "pulado" }>`.
  - Exemplos: `escolherExemplos(nicho, curadoria, produto.id)`.
  - Redator → `respostaRedator`; inválido → lança `Error("ia_inutil")`.
  - Crítico (se `comCritico`, 30 s / 4.000 tokens) → reordena pela nota, aplica `texto`/`headline` afiados; falha/índices inválidos/repetidos → ignora o que for inválido; se nada válido, ordem do redator e `critico: "falhou"`.
  - `selecionar(..., { historico, banco: exemplos de curadoria.exemplos .g, alvo: 16 })`; escolhidos → `ganchos`; `resto` → `ganchosAlt`; gancho com `base` vira `ref` = `@creator` do exemplo, `link` = `l`, `base` = texto do exemplo.
  - CTAs do banco (`curadoria.ctax`) só como `ctasAlt`.
- Constantes exportadas: `LIMITE_REDATOR_MS = 75_000`, `TOKENS_REDATOR = 12_000`, `LIMITE_CRITICO_MS = 30_000`, `TOKENS_CRITICO = 4_000`.

- [ ] **Step 1: Testes que falham** (com `chamar` falso): `redator + crítico: 16 escolhidos na ordem da nota, recusados em ganchos_alt antes do banco`; `crítico com índice fora da faixa ou repetido é ignorado` (Review Focus 2); `crítico que estoura o tempo não derruba: seleção pela ordem do redator, critico=falhou`; `sem crítico (rota antiga) pede 20 e escolhe 16`; `gancho adaptado do banco leva ref e link do exemplo`; `redator inútil lança ia_inutil`; `CTAs do banco só em ctas_alt`; `historicoDeRoteiros: vazio dá [], corta em 60, mais recente primeiro` (Review Focus 5); `juntarRoteiroIa completa com o banco só abaixo de 16 e devolve curtos vazio`.
- [ ] **Step 2–4:** FAIL → implementar → `npx vitest run src/lib/curadoria src/lib/preparacao` PASS.
- [ ] **Step 5: Commit** `feat(curadoria): redator + crítico com seleção sem repetição`

### Task 6: Ligar nas rotas

**Files:**
- Modify: `app/src/lib/produtos/curadoriaIa.ts` (usa `gerarCuradoria` com crítico; novas deps), `app/src/lib/produtos/depsCuradoria.ts`, `app/src/lib/ia/rotas.ts` (roteiro e gancho), `app/src/lib/ia/deps.ts`
- Test: `app/src/lib/produtos/curadoriaIa.test.ts`, `app/src/lib/ia/rotas.test.ts`

**Interfaces:**
- Consumes: `gerarCuradoria`, `historicoDeRoteiros`, `promptGanchoUnico`, `escolherExemplos`, `TIPOS`.
- Produces: nas duas deps, `historico(creatorId: string, excetoProdutoId: string): Promise<string[]>` (lê os `roteiros` vivos dos produtos da creator, menos o do produto, mais recentes primeiro, até 5 roteiros, passa por `historicoDeRoteiros`) e, em `DepsCuradoriaIa`, `edicoesDaDona(creatorId): Promise<{antes:string;depois:string}[]>` (mesma consulta de `lib/ia/deps.ts`; extrair para um helper compartilhado).
- `curadoriaIa`: `gerarCuradoria({... comCritico: true, ganchos: 28, limiteRedatorMs: LIMITE_REDATOR_MS })`; log com `critico` e quantos ganchos; aviso/estados como hoje.
- `rotas.ts` roteiro: `gerarCuradoria({... imagens: [], comCritico: false, ganchos: 20, limiteRedatorMs: LIMITE_ROTEIRO_MS })`.
- `rotas.ts` gancho: `promptGanchoUnico` com `tiposFaltando` = tipos do `TIPOS` com menos de 2 nos ganchos atuais da sessão (todos, se nenhum faltar), `historico` da creator e exemplos de `escolherExemplos(nicho, cur, sessaoId)`. Módulo e CTA continuam com `promptItem`.

- [ ] **Step 1: Testes que falham:** `curadoria em segundo plano chama redator e crítico e grava 16 ganchos` (substitui o teste de uma chamada); `crítico falhou ainda grava e avisa pronta`; `histórico e edições chegam ao prompt do redator`; `rota roteiro: uma chamada, sem crítico, 16 ganchos`; `gancho único pede tipo que falta e recebe o histórico`.
- [ ] **Step 2–4:** FAIL → implementar → `npx vitest run src/lib/produtos src/lib/ia` PASS; `npx tsc --noEmit -p .` e `npx eslint src/lib` sem erro.
- [ ] **Step 5: Commit** `feat(curadoria): curadoria, rota antiga e Reescrever com o novo Staffy`

### Task 7: Comparativo antes x depois

**Files:**
- Create: `app/scripts/comparar-curadoria.ts`
- Modify: `app/src/lib/ia/prompts.ts` (mantém `promptRoteiro` antigo, com comentário "só para o comparativo do plano 18")

**Interfaces:**
- Consumes: `promptRoteiro` (antigo), `juntarRoteiroIa`, `gerarCuradoria`, `chamarClaude`, leitura de produto + fotos do R2 com as mesmas funções de `depsCuradoria.ts` (somente leitura).
- Uso (Victor, no Mac): `cd app && npx tsx --conditions=react-server --env-file=<arquivo de env> scripts/comparar-curadoria.ts --exemplos <banco.json> <produtoId> [<produtoId>…]`. Os exemplos novos vêm de um JSON gerado pelo mesmo `gerar-banco-ganchos.py` (flag `--json`), não do banco, para não depender do import. Nada é gravado no banco.
- Saída: `docs/superpowers/notas/2026-12-06-18-comparativo.md` — por produto: 16 ganchos de hoje x 16 novos (tipo, fala, headline, ação), CTAs dos dois e uma linha com "tipos distintos" e "pares parecidos" de cada lado (via `parecido`). O PDF é gerado pelo Claude a partir do `.md`.

- [ ] **Step 1:** implementar o script (sem teste automatizado: é ferramenta de avaliação de uso único; checagem é rodar com `--seco`, que só imprime os produtos e as contagens de exemplos sem chamar a IA).
- [ ] **Step 2:** `cd app && npx tsc --noEmit -p .` sem erro.
- [ ] **Step 3: Commit** `chore(curadoria): script de comparativo antes x depois`

### Task 8: Conferência, comparativo e entrega

- [ ] **Step 1:** suíte completa em 3 partes (`src/app`, `src/lib`, `test/*` + design-system), `tsc`, `eslint` (0 erros), `cd supabase && npm test`.
- [ ] **Step 2:** revisão final da branch (subagente no modelo mais capaz) + uma passada de correções com TDD.
- [ ] **Step 3: [Victor]** rodar o comparativo nos 3 produtos (Regata Poliamida, Kit 3 t-shirts Clea Store, Conjunto academia) e mais um parecido em seguida (variedade); Claude gera o PDF; Victor e Vanessa escolhem.
- [ ] **Step 4: [Victor]** `npm run build`, push da `ganchos-18`, `supabase db push` em staging; Claude confere no preview uma curadoria nova num produto de teste.
- [ ] **Step 5: [Victor, após aprovação]** backup do prod, merge na `main`, `npm run build`, push, `supabase db push` em prod.
