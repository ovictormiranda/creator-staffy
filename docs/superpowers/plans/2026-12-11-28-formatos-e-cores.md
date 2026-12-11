# 28 — Formatos e cores Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a creator escolhe o formato da gravação (e, em roupa, como usar as cores) e o Staffy escreve o roteiro dentro dele.

**Architecture:** uma lista de formatos (`lib/curadoria/formatos.ts`) com instruções e travas; o redator recebe um bloco FORMATO/CORES; o roteiro gerado guarda `formato_roteiro`/`cores_modo`; a sessão herda e trava o corpo em "34" nos formatos de 3 looks; a tela ganha o campo de cores (roupa) e o seletor de formato (criação do produto e "Pedir ganchos novos").

**Tech Stack:** Next.js 16 / React 19 / TypeScript / zod / vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-28-formatos-e-cores-design.md`

## Global Constraints
- Roupa = `temTamanhos(nicho)` (Moda, Fitness). Cores só em roupa, sempre opcionais; até 8 cores de até 24 caracteres.
- Nomes dos campos: `dados.cores: string[]` e `dados.formato_inicial: { formato: FormatoK; coresModo: CoresModo }` no produto; `formato_roteiro` e `cores_modo` no conteúdo do roteiro e na sessão. Ruling: não usar `formato`/`formatos` (já são do vídeo único).
- `FormatoK = "livre" | "tres_formas" | "tres_ocasioes" | "cores" | "unboxing" | "provador" | "teste" | "preco" | "pros_contras"`; `CoresModo = "nao" | "parte" | "todos"`.
- Roupa só: `tres_formas`, `tres_ocasioes`, `provador`, `cores` (este com ≥ 2 cores). 3 looks: `tres_formas`, `tres_ocasioes`, `cores` → corpo `"34"`. `cores` força `cores_modo = "todos"`.
- Roteiro sem `formato_roteiro` = `livre`; produto sem cores → `cores_modo = "nao"`.
- Formato inválido para o produto no servidor → 400 `{ erro: "formato_invalido" }`.
- Copy da trava: "Esse formato mostra 3 looks: o vídeo precisa de 3 a 4 módulos."
- Sem migração. Uma chamada do redator, como hoje.
- Testes: `cd app && NODE_PATH=~/rolldown-linux/node_modules npx vitest run <paths>`; `timeout 100 npx tsc --noEmit -p .`; `npx eslint src`.

## Review Focus
1. Produto de Beleza chegando com `formato: "provador"` ou com `cores` no corpo do pedido → 400 / cores ignoradas.
2. Formato Cores e depois ela apaga cores do produto (fica com 1) → ciclo novo não oferece Cores; roteiro antigo não muda.
3. Sessão copiada de curadoria de 3 looks → começa em "34"; ação `plano` com `corpo: "12"` não muda.
4. Curadoria anterior (sem `formato_roteiro`) → Livre, nada travado.
5. Cores com espaços, repetidas (maiúscula/minúscula) ou vazias → limpas e sem duplicata.

---

### Task 1: Lista de formatos

**Files:** Create `app/src/lib/curadoria/formatos.ts`; Test `app/src/lib/curadoria/formatos.test.ts`

**Interfaces — Produces:**
- `FORMATOS: Record<FormatoK, { nome: string; frase: string; roupa: boolean; looks: boolean; instrucoes: string }>` (nomes da spec: "Livre", "1 peça 3 formas de usar", "1 peça 3 ocasiões", "Cores: quando usar cada uma", "Unboxing/react", "Provador com corpo real", "Teste na câmera", "Comparação de preço", "Prós e contras").
- `limparCores(v: unknown): string[]` (strings, trim, sem vazias, sem repetir ignorando maiúsculas, máx. 8, 24 chars).
- `formatosDoProduto(nicho: string, cores: string[]): FormatoK[]` (ordem da tabela).
- `validarFormato(f: string, nicho: string, cores: string[], modo: string): { formato: FormatoK; coresModo: CoresModo } | null` (null = inválido; normaliza: sem cores → "nao"; `cores` → "todos").
- `ehDeLooks(f: unknown): boolean`; `formatoDoRoteiro(r: { formato_roteiro?: unknown }): FormatoK` (desconhecido → "livre").
- `blocoFormato(f: FormatoK, cores: string[], modo: CoresModo): string` ("" para livre sem cores).
- [ ] **Step 1:** testes: `formatosDoProduto("Beleza", ["rosa","nude"])` = `["livre","unboxing","teste","preco","pros_contras"]`; `formatosDoProduto("Moda", ["preto"])` não tem `cores` e tem `tres_formas`,`provador`; com 2 cores tem `cores`; `validarFormato("provador","Beleza",[], "parte") === null`; `validarFormato("cores","Moda",["a","b"],"parte")` → `{formato:"cores",coresModo:"todos"}`; `validarFormato("livre","Moda",[],"todos")` → coresModo "nao"; `validarFormato("xyz",...) === null`; `limparCores([" Preto","preto","", 3, "x".repeat(30), ...9 mais])` → `["Preto","x"*24, ...]` com no máx. 8; `blocoFormato("preco",[],"nao")` contém "nunca cite marca"; `blocoFormato("pros_contras",…)` contém "nunca invente defeito"; `blocoFormato("livre",["preto","off-white"],"parte")` contém "preto, off-white" e "metade"; `blocoFormato("livre",[],"nao") === ""`; `formatoDoRoteiro({})==="livre"`; `ehDeLooks("tres_ocasioes")`.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** commit `feat(app): lista de formatos e cores (28)`.

### Task 2: Redator e reescrever dentro do formato

**Files:** Modify `app/src/lib/curadoria/prompts.ts` (`EntradaRedator` + `promptRedator`, `promptGanchoUnico`), `app/src/lib/curadoria/gerar.ts` (`EntradaGerar` + conteúdo), `app/src/lib/ia/rotas.ts` (prompt de item/gancho usa o formato do roteiro da sessão). Tests: `prompts.test.ts`, `gerar.test.ts`, `lib/ia/rotas.test.ts`.

**Interfaces:** Consumes Task 1. Produces `EntradaRedator.formato?: { formato: FormatoK; cores: string[]; coresModo: CoresModo }`, `EntradaGerar.formato?` (mesmo tipo), conteúdo gerado com `formato_roteiro` e `cores_modo` (livre/nao quando ausente); `promptGanchoUnico` recebe `bloco?: string`.
- [ ] **Step 1:** testes: `promptRedator({...base, formato:{formato:"tres_formas",cores:[],coresModo:"nao"}})` contém "FORMATO" e "Look 1"; sem formato, o prompt é igual ao de hoje (snapshot da string atual); `gerarCuradoria` com formato → `conteudo.formato_roteiro === "tres_formas"` e `cores_modo === "nao"`; sem formato → `"livre"`/`"nao"`; reescrever gancho numa sessão com `formato_roteiro: "preco"` → prompt contém "nunca cite marca".
- [ ] **Step 2–4:** FAIL → implementar (o bloco entra logo depois do bloco do produto) → PASS. **Step 5:** commit `feat(app): redator escreve dentro do formato (28)`.

### Task 3: Servidor — produto, curadoria e ganchos novos

**Files:** Modify `app/src/lib/preparacao/montagem.ts` (`tratarProdutoNovo` aceita `cores?: string[]` e `formato?: {formato, coresModo}` → `criarProduto(..., { cores, formatoInicial })`; editar aceita `cores?`), `app/src/lib/preparacao/deps.ts` (gravar em `dados.cores`/`dados.formato_inicial`, merge no jsonb sem apagar o resto), `app/src/lib/produtos/curadoriaIa.ts` (lê `dados.formato_inicial` + `dados.cores`, revalida, passa `formato` ao `gerarCuradoria`), `app/src/lib/ia/rotas.ts` (`roteiro` aceita `formato?: string`, `coresModo?: string`; valida com `validarFormato`; 400 `formato_invalido`). Tests nos `.test.ts` de cada um.

**Interfaces:** Consumes Tasks 1–2.
- [ ] **Step 1:** testes: produto novo de Moda com `cores:[" preto","Preto","verde"]` grava `["preto","verde"]` e `formato_inicial`; de Beleza com cores → grava sem cores; formato de roupa em Beleza → 400 `formato_invalido`; editar Moda troca cores sem perder `descricao`/fotos (deps fake recebe só `cores`); curadoria em segundo plano com `formato_inicial: {formato:"tres_ocasioes",coresModo:"parte"}` chama o redator com esse formato; `formato_inicial` que ficou inválido (cores apagadas) cai em livre; `/api/ia/roteiro` com `{produtoId, novo:true, formato:"cores", coresModo:"parte"}` e 2 cores → redator com coresModo "todos"; com 1 cor → 400.
- [ ] **Step 2–4:** FAIL → implementar → PASS. **Step 5:** commit `feat(app): formato e cores no servidor (28)`.

### Task 4: Sessão herda o formato e trava o corpo

**Files:** Modify `app/src/lib/preparacao/sessao.ts` (`novaSessao`: `formato_roteiro`, `cores_modo` do roteiro; `corpo: "34"` se `ehDeLooks`), `app/src/lib/preparacao/tipos.ts` (`Sessao.formato_roteiro?`, `Sessao.cores_modo?`, `RoteiroProduto.formato_roteiro?`, `cores_modo?`), `app/src/lib/preparacao/acoes.ts` (caso `plano`: ignora `corpo` diferente de "34" quando `ehDeLooks(s.formato_roteiro)`, com aviso igual à copy da trava), `app/src/app/app/sessao/_componentes/PainelPlano.tsx` (linha "Formato: <nome>" quando não é livre), `MudarPlano.tsx` (formato de looks: no lugar do SegmentedControl de tamanho, texto `3 a 4 módulos · 35–50 s` + copy da trava). Tests: `sessao.test.ts`, `acoes.test.ts`, `conferencia.test.tsx` ou teste novo `formato.test.tsx`.
- [ ] **Step 1:** testes: `novaSessao` de roteiro `tres_formas` → `corpo "34"`, `formato_roteiro "tres_formas"`; sem campo → `"12"`, sem `formato_roteiro`; ação `plano {corpo:"12"}` em sessão de looks → sessão igual + aviso com a copy; em sessão livre muda como hoje; PainelPlano mostra "Formato: 1 peça 3 formas de usar"; MudarPlano de looks mostra a copy e não tem o controle "Tamanho".
- [ ] **Step 2–4:** FAIL → implementar → PASS. **Step 5:** commit `feat(app): sessão no formato do roteiro (28)`.

### Task 5: Telas — cores no produto e seletor de formato

**Files:** Create `app/src/app/app/_componentes/CampoCores.tsx` e `SeletorFormato.tsx` (+ css); Modify `ProdutoNovo.tsx` (campo cores se roupa; seletor quando `modo === "ia"`; manda `cores` e `formato`), `EditarProduto.tsx` (campo cores se roupa), `Preparando.tsx` (seletor junto de "Pedir ganchos novos ao Staffy"; manda `formato`/`coresModo` no POST), página que carrega `Preparando` (passar `nicho` e `cores` do produto). Tests: `produtos.test.tsx`, `pagina.test.tsx`, teste novo `seletorFormato.test.tsx`.

**Interfaces:** Consumes Task 1. Produces `CampoCores({ cores, aoMudar })` (Enter ou vírgula adiciona; botão "Remover <cor>"); `SeletorFormato({ nicho, cores, valor, aoMudar })` com `valor: { formato: FormatoK; coresModo: CoresModo }` (formato "Livre" e cores "Em parte dos vídeos" de início; seletor de cores some sem cores; Cores trava "Em todos").
- [ ] **Step 1:** testes: Moda mostra "Cores (opcional)", Beleza não; digitar "preto" + Enter cria chip, "Remover preto" tira; SeletorFormato de Beleza não lista "Provador com corpo real"; Moda com 2 cores lista "Cores: quando usar cada uma" e ao escolher mostra "Em todos" travado; produto novo envia `cores` e `formato` no corpo do POST; ciclo novo envia `{produtoId, novo:true, formato, coresModo}`; "Usar a curadoria de dd/mm" não mostra seletor.
- [ ] **Step 2–4:** FAIL → implementar → PASS; suítes `src/app` e `src/lib` completas, css/ds/varredura, tsc, eslint. **Step 5:** commit `feat(app): cores no produto e seletor de formato (28)`.
