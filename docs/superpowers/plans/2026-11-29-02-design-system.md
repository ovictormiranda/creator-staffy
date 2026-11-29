# Plano 02: design system portado — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Levar o design system Creator Staffy v3 para dentro do app como componentes React/TypeScript tipados, com o mesmo HTML e o mesmo CSS do original, uma página `/design-system` com tudo nos dois temas e o `DESIGN.md` como contrato visual.

**Architecture:** O original é um `bundle.js` legível (971 linhas, JS puro com `React.createElement`, 47 funções, global `window.CreatorStaffy`) + `bundle.css` + `tokens.css` + `index.d.ts` (tipos documentados) + README e `preview.html` por componente. O CSS e os tokens são copiados quase sem mudança (são o contrato visual). Os componentes são reescritos em TSX com as mesmas classes e a mesma marcação, e o próprio `bundle.js` original vira o **oráculo dos testes**: cada componente portado é renderizado lado a lado com o original (mesmas props) e o HTML precisa ser idêntico. Componentes com estado também são comparados depois das mesmas interações.

**Tech Stack:** Next.js 16 (App Router, `cacheComponents`), React 19, Tailwind 4 (`@theme inline` mapeando os tokens), Vitest + Testing Library, `react-dom/server` (`renderToStaticMarkup`) para paridade.

**Spec:** `docs/superpowers/specs/2026-11-29-creator-staffy-fase1-design.md` (seção 8). Guia do curso: aula 4.3 "aplicar sistema de design".

## Global Constraints

- Fonte (só leitura): `../creatoros/produto/design-system/` (na VM: `$HOME/mnt/creatoros/produto/design-system`). Nunca escrever lá.
- Destino: `app/src/design-system/` (componentes, estilos, `references/`); fontes em `app/public/fonts/`.
- Nomes de componentes, props, valores padrão e classes CSS iguais ao original (`index.d.ts` + `bundle.js`). Textos internos dos componentes em pt-BR exatamente como no original.
- Nenhum valor de cor/medida fixo nos componentes: só tokens (`var(--…)`), como no original.
- Sem acesso à rede no build: remover o `@import` do Google Fonts (Figtree) do `bundle.css`; a pilha de fontes cai para `system-ui` se a Satoshi não carregar.
- Componentes sem estado nem handlers ficam como Server Components; os que usam hooks ou eventos levam `"use client"`. Nenhum acesso a `window`/`document` durante a renderização (só em efeitos e handlers).
- Até 350 linhas por arquivo (a pasta `references/` fica fora do lint e do `tsc`).
- Raiz do app com a classe `cs-frame` (as regras responsivas usam container queries com nome `cs`).
- Tema: atributo `data-theme="light" | "dark"` no `<html>`; sem atributo vale o claro.

## Review Focus

1. Renderização no servidor: qualquer componente que toque `window`/`document` ao renderizar quebra a página. Teste na Task 9 (todos os componentes renderizados num ambiente `node`, sem DOM).
2. Tema escuro: componente com cor fixa fica ilegível no escuro. Verificação visual na Task 10 (os dois temas lado a lado).
3. Áreas de toque menores que 44 px no iPad. Verificação visual na Task 10 (largura 834 px), conferindo `size="auto"` em botões, campos e controles.
4. Texto longo em pt-BR estourando a largura no iPhone (390 px). Verificação visual na Task 10 com rótulos longos.
5. Foco e teclado: o `Modal` precisa devolver o foco ao fechar e fechar com Esc; o `Teleprompter`, responder ao teclado como o original. Testes de interação nas Tasks 7 e 8.

---

### Task 1: Tokens, fontes, CSS e referências

**Files:**
- Create: `app/src/design-system/styles/tokens.css` (cópia de `tokens.css`, com as URLs das fontes trocadas de `fonts/…` para `/fonts/…`), `app/src/design-system/styles/components.css` (cópia de `components/bundle.css` sem a linha do `@import` do Google Fonts), `app/public/fonts/Satoshi-{Regular,Medium,Bold}.woff2`, `app/src/design-system/references/` (cópias de `components/bundle.js`, `components/index.d.ts`, `README.md`, `api/`, e de cada `components/<Nome>/README.md` e `preview.html`, mantendo as pastas)
- Modify: `app/src/app/globals.css` (importar `tokens.css` e `components.css`; bloco `@theme inline` ligando ao Tailwind: cores `--color-<token>: var(--<token>)` para cada token de cor, `--font-sans: var(--font-sans)`, raios e espaços), `app/src/app/layout.tsx` (`<body className="cs-frame">`), `app/eslint.config.mjs` e `app/tsconfig.json` (ignorar `src/design-system/references/**`)
- Test: `app/src/design-system/styles/styles.test.ts`

**Interfaces:**
- Produces: classes `cs-*` e variáveis de token disponíveis globalmente; utilitários Tailwind `bg-ground`, `text-ink`, `bg-acid`, etc.; `references/bundle.js` usado como oráculo a partir da Task 2.

- [ ] **Step 1: Teste que falha** (`styles.test.ts`, lendo os arquivos com `fs`):
  - `components.css` não contém `fonts.googleapis.com`;
  - `tokens.css` contém `url("/fonts/Satoshi-Regular.woff2")`, a de 500 e a de 700, e `font-display: swap`;
  - toda `var(--x)` usada em `components.css` está definida em `tokens.css` (ou é `--cs-*` local definido no próprio `components.css`);
  - `globals.css` importa os dois arquivos e tem `@theme inline`.
- [ ] **Step 2: Rodar** `npm test -- --run src/design-system/styles` → FAIL (arquivos não existem).
- [ ] **Step 3: Copiar e ajustar** como descrito em Files.
- [ ] **Step 4: Rodar** o teste → PASS; `npm run check && npm run build` → verde (build sem rede).
- [ ] **Step 5: Commit** (`feat(ds): tokens, fontes Satoshi e CSS do design system`).

### Task 2: Oráculo de paridade

**Files:**
- Create: `app/test/ds-oracle.ts`, `app/test/ds-oracle.test.ts`

**Interfaces:**
- Produces:
  - `loadOriginal(): Record<string, unknown>`: executa `references/bundle.js` num `new Function("window", código)` com `window = { React, CreatorStaffy: undefined }` (React 19 do app) e devolve `window.CreatorStaffy`. Carrega uma vez.
  - `expectSameMarkup(nome: string, nosso: React.ComponentType<any>, props: object): void`: `renderToStaticMarkup` do original e do nosso com as mesmas props; compara as strings, normalizando só a ordem de atributos (via `DOMParser` + serialização ordenada).
  - `renderBoth(nome, nosso, props)`: renderiza os dois em contêineres separados com Testing Library e devolve `{ original, nosso }` para testes de interação, que fazem a mesma sequência de eventos nos dois e comparam `innerHTML` normalizado.

- [ ] **Step 1: Teste que falha:** `loadOriginal()` devolve um objeto com as 45 exportações do original (Button … ActionBar, incluindo `toast`, `Menu`, `VersionedField`, `ScriptItemList`, `ActionBar`); `expectSameMarkup` lança quando o "nosso" é um componente que devolve `<button class="x">` diferente do original `Button`.
- [ ] **Step 2: Rodar** → FAIL. **Step 3: Implementar.** **Step 4: Rodar** → PASS.
- [ ] **Step 5: Commit** (`test(ds): oráculo de paridade com o bundle original`).

### Tasks 3–9: portar os componentes

Regra comum às Tasks 3–9, para cada componente:
1. Ler a função no `references/bundle.js`, o tipo no `references/index.d.ts`, o README e o `preview.html`.
2. **Teste que falha:** um `describe("<Nome>")` em `app/src/design-system/components/<grupo>.test.tsx` com `expectSameMarkup` para **todas as combinações de props usadas no `preview.html`** daquele componente (copiar os objetos de props do preview) e, para componentes com estado, um teste de interação com `renderBoth` repetindo os mesmos eventos nos dois.
3. Rodar → FAIL (componente não existe).
4. Implementar em `app/src/design-system/components/<Nome>.tsx`: props tipadas a partir do `index.d.ts` (os comentários de documentação vão junto, traduzidos para pt-BR), mesma marcação e classes do original, `cn` de `@/lib/cn` no lugar de `cx`. Auxiliares internos do original (`Arrow`, `FieldShell`) viram módulos internos não exportados pelo índice.
5. Rodar → PASS. Commit por task.

| Task | Componentes | Arquivo de teste | Interações a cobrir |
|---|---|---|---|
| 3 | `Icon` (+ tipo `IconName` com todos os nomes do original), `Button`, `IconButton`, `Chip`, `StepBadge`, `Avatar`, `Card`, `SourceTag`, `ActionBar` | `primitives.test.tsx` | `IconButton` com contador; `Card` com `as` |
| 4 | `StatCard`, `ProgressBar`, `Heatmap`, `WeekBoard`, `InsightBanner`, `EmptyState` | `data.test.tsx` | `InsightBanner` (estado interno do original) |
| 5 | `NavSidebar`, `TabBar`, `SegmentedControl`, `SearchField`, `Menu` | `navigation.test.tsx` | troca de item em `TabBar` e `SegmentedControl`; abrir/fechar `Menu` |
| 6 | `TextField`, `TextArea`, `Select`, `DatePicker`, `Checkbox`, `RadioGroup`, `Switch`, `Stepper` (+ `FieldShell` interno) | `forms.test.tsx` | digitar, marcar, escolher, `+`/`−` do `Stepper` com limites |
| 7 | `Modal`, `Toast`, `ToastViewport`, `toast()`, `UploadDropzone`, `UploadProgress` | `feedback.test.tsx` | `Modal`: abre, Esc fecha, foco volta ao botão que abriu; `toast()` mostra e some; soltar arquivo no `UploadDropzone` chama `onFiles` |
| 8 | `VersionedField`, `ScriptItemCard`, `ScriptItemList`, `VideoReviewPlayer`, `Teleprompter` | `production.test.tsx` | versões anterior/próxima/editar/IA (`onGenerate`); reprovar exige motivo; teclas do `Teleprompter` |
| 9 | `TimerCard`, `Scoreboard`, `StreakBadge`, `GoalRing`, `LevelProgress`, `AchievementCard` | `gamification.test.tsx` | iniciar/pausar `TimerCard` com relógio falso (`vi.useFakeTimers`) |

Na **Task 9**, além disso:
- [ ] **Índice:** `app/src/design-system/index.ts` exporta todos os componentes e tipos públicos com os mesmos nomes do `window.CreatorStaffy` (sem `Arrow` e `FieldShell`).
- [ ] **Teste de cobertura do porte:** `index.test.ts` confere que as chaves exportadas pelo índice são exatamente as do `loadOriginal()`.
- [ ] **Teste de renderização no servidor** (`// @vitest-environment node`): cada componente do índice, com as props do primeiro caso do seu preview, passa por `renderToString` sem lançar.

Se o `renderToStaticMarkup` do original divergir só por algo que o React 19 faz diferente do 18 (não por diferença de porte), registrar um `Ruling:` e normalizar no oráculo, nunca no componente.

### Task 10: Página `/design-system` e verificação visual

**Files:**
- Create: `app/src/app/design-system/page.tsx` e seções em `app/src/app/design-system/_sections/*.tsx` (uma por grupo das Tasks 3–9, cada uma até 350 linhas), `app/src/app/design-system/theme-toggle.tsx` (`"use client"`, troca `data-theme` no `<html>`)
- Test: `app/src/app/design-system/page.test.tsx`

**Interfaces:**
- Consumes: `@/design-system` (índice da Task 9).
- Produces: rota `/design-system` com `metadata.robots = { index: false }`, mostrando cada componente com os mesmos exemplos do `preview.html` (inclusive rótulos longos em pt-BR), nas larguras 390, 834 e 1280 (molduras `cs-frame` como no preview), com o botão de tema.

- [ ] **Step 1: Teste que falha:** a página renderiza um título de seção para cada grupo e pelo menos um exemplo de cada componente exportado (procura por `data-ds-example="<Nome>"`).
- [ ] **Step 2: Rodar** → FAIL. **Step 3: Implementar.** **Step 4: Rodar** → PASS; `npm run check && npm run build` verde.
- [ ] **Step 5: Verificação visual** (Review Focus 2, 3 e 4): subir `npm run start` e tirar capturas de `/design-system` em 390, 834 e 1280 px, nos temas claro e escuro, com Playwright (`npx playwright install chromium` na VM; se não instalar, entregar ao Victor o roteiro para olhar no Mac). Abrir os `preview.html` originais e comparar lado a lado. Eles precisam do React 18 em UMD (o React 19 não tem mais UMD): baixar `react@18` e `react-dom@18` com `npm pack` numa pasta temporária fora do repositório e servir junto com `references/`, `tokens.css` e `components.css` só para a captura. Anotar no ledger cada diferença e corrigir as que forem de porte.
- [ ] **Step 6: Commit** (`feat(ds): página /design-system com os dois temas`).

### Task 11: Documentação

**Files:**
- Create: `DESIGN.md` (raiz)
- Modify: `docs/design.md`, `AGENTS.md`, `CLAUDE.md`, `docs/setup.md`

- [ ] **Step 1:** `DESIGN.md` como contrato visual, a partir do README do design system: princípios (um destaque acid por tela, ink/paper/ground/panel, violeta só em gráficos), tipografia (Satoshi 400/500/700 e a escala), espaçamento, forma, estados, movimento, responsivo e toque (`cs-frame`, breakpoints, 44 px, `size="auto"`), regras de texto em pt-BR, como usar (`import { Button } from "@/design-system"`), como criar um componente novo (tokens, classes `cs-`, teste de paridade quando houver original, exemplo na `/design-system`), onde ficam as referências.
- [ ] **Step 2:** `docs/design.md` aponta para `DESIGN.md` e `/design-system`; `AGENTS.md` ganha a regra "toda tela usa `@/design-system`; cor e medida só por token"; `docs/setup.md` registra a remoção do Google Fonts e as decisões tomadas no ledger.
- [ ] **Step 3: Verificar** que todos os caminhos citados existem e `make check` fica verde.
- [ ] **Step 4: Commit** (`docs(ds): DESIGN.md e regras de uso`).
