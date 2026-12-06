# 17 (fase 1) — Diagnóstico de UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um script de varredura reutilizável e um relatório tela por tela (print, problema, regra, correção) para o
Victor e a Vanessa marcarem antes da fase 2.

**Architecture:** `app/scripts/varredura-ux.js` exporta uma função pura de classificação (testada com medidas
falsas) e uma função de página que mede o DOM e chama a classificação; o executor cola a função de página no
navegador do app (preview de staging, logado) em cada tela e largura. O relatório é um documento vivo (Claude Docs)
com os prints.

**Tech Stack:** JavaScript puro (sem dependência), Vitest, navegador do app (browser_repl), Claude Docs.

**Spec:** `docs/superpowers/specs/2026-12-06-17-revisao-ux-design.md`

## Global Constraints

- Larguras: 390, 834, 1280 px. Toque mínimo 44 px abaixo de 1200 px. Vazamento com tolerância de 1 px; elementos
  ocultos (`display:none`, `visibility:hidden`, tamanho 0) não contam.
- Régua de textos (`DESIGN.md`): "você"; botões são verbos; títulos < 8 palavras; caixa de frase (só `eyebrow` em
  maiúsculas); sem exclamação nem emoji; números em formato brasileiro.
- Só staging, só tema claro, sem criar dados em prod; prints sem e-mail/código.
- Prioridade de cada item: `quebra` | `confunde` | `polimento`.

## Review Focus

1. Botão com ícone e sem texto (IconButton) → acusado como "sem nome" só se também não tiver `aria-label` →
   `classificar: ícone com aria-label não é acusado` (Task 1).
2. Texto que quebra em duas linhas dentro do botão (altura cresce) não é vazamento; texto cortado/fora é →
   `classificar: quebra de linha não acusa, scrollWidth maior acusa` (Task 1).
3. Rolagem horizontal causada só pela barra de chips com `overflow-x:auto` proposital (filtros) não é rolagem da
   página → `classificar: contêiner rolável próprio não conta como rolagem da página` (Task 1).
4. Tela que só existe com dados (revisão, gravação) sem dados no staging → anotada no relatório como "não
   conferida: falta dado", nunca pulada em silêncio (Task 2, lista de telas).
5. Alvo pequeno dentro de texto corrido (link no meio da frase) → não acusado (regra WCAG de exceção inline) →
   `classificar: link em linha no texto não acusa toque pequeno` (Task 1).

---

### Task 1: Script de varredura

**Files:** Create `app/scripts/varredura-ux.js`, `app/scripts/varredura-ux.test.ts`

**Interfaces — Produces:**
```js
/** medidas: lista de { tipo: "botao"|"link"|"img"|"pagina"|"texto", seletor, nome, alt, inline, oculto,
 *   largura, altura, scrollWidth, clientWidth, rolavelProprio, texto } ; largura da tela */
export function classificar(medidas, larguraTela) // → [{ regra: "vaza"|"rola"|"toque"|"sem-alt"|"sem-nome", seletor, detalhe }]
export function medirPagina() // roda no navegador: coleta as medidas do document e devolve classificar(...)
```

- [ ] **Step 1: Write the failing tests** (`varredura-ux.test.ts`): `botão com scrollWidth > clientWidth + 1 acusa
  vaza`; `quebra de linha não acusa, scrollWidth maior acusa`; `página com scrollWidth > largura acusa rola`;
  `contêiner rolável próprio não conta como rolagem da página`; `botão de 32 px a 390 acusa toque, a 1280 não`;
  `link em linha no texto não acusa toque pequeno`; `img sem alt acusa; alt="" decorativa não`; `ícone com
  aria-label não é acusado; sem nome acusa`; `oculto não conta`.
- [ ] **Step 2: Run** `cd app && npx vitest run scripts/varredura-ux.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3: Implement** `classificar` e `medirPagina` (botões = `button, [role=button], a.cs-btn`; textos de
  selo/chip = `.cs-chip, .selo-amostra, .produtos-filtro`; nome = texto visível ou `aria-label`).
- [ ] **Step 4: Run** → PASS. Ajustar `vitest.config.mts` para incluir `scripts/` se preciso (Ruling no ledger).
- [ ] **Step 5: Commit** — `feat(app): script de varredura de UX`

### Task 2: Varredura e olhar tela por tela

Sem código do app. No navegador do app (preview de staging da `ux-17`, logado), para cada tela da lista, em 390,
834 e 1280: rodar `medirPagina()` (colada via `page.evaluate`), tirar o print, olhar textos e caminho. Guardar os
achados em `.superpowers/sdd/<plano>/achados.json` (`{tela, largura, regra|olhar, detalhe, print, prioridade}`).

Telas (ordem do dia dela): `/app` (Estúdio) · `/app/produtos` (filtros, Amostras) · `/app/produtos/novo` ·
`/app/produtos/<id>` (com e sem curadoria; amostra contando) · `/app/sessao/nova` · `/app/sessao/<id>`
(curadoria/roteiro, gravação, envio, revisão — o que o staging tiver) · `/app/videos` · `/app/acervo` ·
`/app/agenda` (mês, semana, dia, ficha) · `/app/avulso` · `/app/mais` · `/app/mais/aparelho` · `/app/espaco` ·
`/entrar` (deslogado: só a tela, sem pedir código).

- [ ] **Step 1:** rodar a varredura em todas as telas × larguras; contar achados por regra.
- [ ] **Step 2:** olhar textos e caminho de cada tela; anotar; agrupar repetidos por componente.
- [ ] **Step 3:** marcar telas não conferidas por falta de dado.

### Task 3: Relatório

- [ ] **Step 1:** documento vivo "Revisão de UX — Creator Staffy" (Claude Docs): resumo (contagens por
  prioridade), depois uma seção por tela na ordem do dia: print, itens (problema · regra · correção proposta ·
  prioridade), textos "como está → como fica"; no fim, itens de componente (valem para várias telas) e telas não
  conferidas. Cada item com espaço para marcar: entra / muda / fica.
- [ ] **Step 2:** commit do script e do resumo dos achados (`docs/superpowers/notas/2026-12-06-17-achados.md`);
  link do documento para o Victor.
