# 17 (fase 2) — Correções de UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplicar os 38 itens do relatório "Revisão de UX — Creator Staffy" (Victor: "todos os 38, como proposto";
textos ajustáveis no preview antes do merge).

**Architecture:** Primeiro o que é de componente (vale para várias telas), depois tela por tela na ordem do dia
dela; cada tarefa muda telas existentes, sem rota nem dado novo. No fim, varredura + Taste no preview.

**Tech Stack:** Next.js 16, React 19, CSS do design system (`components.css`, `app.css`), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-06-17-revisao-ux-design.md` · Relatório (ids E1…M4, C1…C3):
https://claude.ai/artifact/XCqa7Bn8ssTVuYryq2XGFE · notas: `docs/superpowers/notas/2026-12-06-17-achados.md`

## Global Constraints

- Régua `DESIGN.md`: "você"; botões são verbos; títulos < 8 palavras; caixa de frase; sem exclamação nem emoji;
  números em formato brasileiro; só tokens (nada de hex novo); toque ≥ 44 px abaixo de 1200 px; um `accent` por tela.
- Textos exatos do relatório (coluna "Correção proposta"); onde ela der duas opções, vale a primeira.
- Curadoria: **"Pedir para o seu Staffy criar"** e **"Criar manualmente"** (produto novo: "Criar e pedir para o seu
  Staffy" / "Criar e fazer manualmente" — Ruling se o rótulo não couber).
- Só tema claro. Nenhuma mudança de dado, rota ou banco.
- Testes que procuram os textos antigos são atualizados para os novos (não removidos).
- Testes: `cd app && NODE_PATH=~/rolldown-linux/node_modules npx vitest run <pasta>`; `tsc --noEmit`; `eslint`.

## Review Focus

1. Barra fixa da revisão (R1) cobrindo o fim da página e a TabBar no celular → a página ganha espaço embaixo do
   tamanho da barra; nada fica escondido atrás → teste `revisão: barra fixa e conteúdo com respiro embaixo` (Task 5).
2. Trocar `ghost` por `secondary` (C1) deixar dois botões fortes lado a lado onde já há um `primary` → hierarquia
   continua clara: só "Cancelar"/"Voltar" ficam `ghost` (Task 1, conferência visual na Task 8).
3. Plural (C3) com 0 ("0 sessões") e números grandes ("1.234 vídeos") → `plural(0,…)` = "0 sessões", milhar com
   ponto → teste `plural: 0, 1, 2 e milhar` (Task 1).
4. Agenda abrindo no Dia (A4) quando o endereço já pede `?visao=semana` → respeita o endereço; só o padrão muda no
   celular → teste `agenda: celular sem visão no endereço abre no Dia; com ?visao=semana fica na Semana` (Task 6).
5. Parecidos escondidos (P6) quando ela digita um nome que tem parecido de verdade → a lista aparece; sem
   parecido, a pergunta some → teste `produto novo: sem parecido pelo nome, a pergunta não aparece` (Task 3).

---

### Task 1: Componentes (C1, C2, C3)

**Files:** `app/src/design-system/styles/components.css`, `app/src/app/app/app.css`, Create
`app/src/lib/texto/plural.ts` + test; telas com `variant="ghost"` (Produto: `PaginaProduto`, `FotosProduto`,
`SecaoAmostra`, `SecaoBrutosEdicoes`; Mais).

**Interfaces — Produces:** `plural(n: number, um: string, varios: string): string` → "1 sessão", "0 sessões",
"1.234 vídeos" (pt-BR).

- [ ] **Step 1: Failing tests:** `plural: 0, 1, 2 e milhar`; nas telas de produto, `ações do produto não são ghost`
  (Adicionar foto, Editar, Textos, Corrigir data, Mudar situação têm classe `cs-btn-secondary`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement:** `plural`; `ghost` → `secondary` exceto Cancelar/Voltar
  (C1); `.produtos-filtro` e chips de filtro (Estúdio, Acervo, Agenda) com `min-height: var(--touch-target)` no
  celular e iPad (C2).
- [ ] **Step 4: Run** `npx vitest run src/lib/texto src/app/app/produtos` → PASS. **Step 5: Commit** `fix(app): botões com contorno, filtros de 44 px e plural`

### Task 2: Estúdio (E1–E8)

**Files:** `app/src/app/app/_componentes/HojeCliente.tsx`, `CuradoriaEstudio.tsx`, `FraseDoDia.tsx`,
`FolhaEtapa.tsx`, `Historico.tsx`, css; tests `estudio.test.tsx`, `cartoes.test.tsx`.

- [ ] **Step 1: Failing tests:** `seção se chama Suas gravações` (E1); `um filtro só, com a contagem nas abas`
  ("Gravação · 5"; os chips de contagem somem) (E2); `semana com legenda gravadas / planejadas e dia vazio sem
  ponto` (E3); `frase do dia inteira, sem reticências` (E4: sem `text-overflow`, 2 linhas no celular); `sem botão
  Produtos no topo` (E5); `folha: 1 sessão` (E6 via `plural`); `vídeo avulso com acento` (E7: o rótulo vem de
  onde o nome é montado — Ruling se for dado); `produto sem foto no desktop mostra a inicial` (E8).
- [ ] **Step 2–4:** RED → implementar → `npx vitest run src/app/app/_componentes` PASS.
- [ ] **Step 5: Commit** `fix(app): Estúdio mais claro (Suas gravações, um filtro, semana com legenda)`

### Task 3: Produtos (P1–P8)

**Files:** `produtos/[id]/_componentes/PaginaProduto.tsx`, `SecaoAmostra.tsx`, `FaixaEtapa.tsx`,
`SecaoCuradoria.tsx`; `produtos/_componentes/ProdutosCliente.tsx`; `lib/produtos/lista.ts`;
`sessao/_componentes/ProdutoNovo.tsx`; css; tests existentes.

- [ ] **Step 1: Failing tests:** `Amostra: botão Mudar situação abre as 3 opções` (P1); `faixa de etapas não tem
  botões` (P2: `ol` sem borda de chip, sem `role=button`); `topo sem ✓ Tenho; selo do prazo quando contando` (P3);
  `curadoria: Pedir para o seu Staffy criar / Criar manualmente` (P4, página e produto novo); `produto novo: sem
  parecido pelo nome, a pergunta não aparece` (P6); `resumo: 34 vídeos · faltam postar 34` (P7); `resumo sem
  curadoria: sem curadoria ainda` (P8). P5 vem da Task 1.
- [ ] **Step 2–4:** RED → implementar → `npx vitest run src/app/app/produtos src/app/app/sessao src/lib/produtos` PASS.
- [ ] **Step 5: Commit** `fix(app): página do produto e curadoria com textos e botões claros`

### Task 4: Sessão — curadoria e roteiro (S1–S4)

**Files:** `sessao/_componentes/ComoGravar.tsx`, `Preparacao.tsx`, `BlocoCorpo.tsx`, `gravar/BlocoRoteiro.tsx`,
`MudarPlano.tsx`; tests da sessão.

- [ ] **Step 1: Failing tests:** `curadoria pronta sem horário` (S1: "Curadoria pronta", sem `hh:mm:ss`);
  `roteiro sem relógio no topo` (S2); `bloco Módulos: 12 prontos · mínimo 6` (S3: "Corpo" → "Módulos" nas telas;
  dados e chaves não mudam); `salvo some depois de 2 s` (S4, timers falsos).
- [ ] **Step 2–4:** RED → implementar → `npx vitest run src/app/app/sessao` PASS.
- [ ] **Step 5: Commit** `fix(app): curadoria sem relógio e com Módulos`

### Task 5: Revisão dos vídeos (R1–R5)

**Files:** `sessao/_componentes/revisao/Revisao.tsx`, `Decisao.tsx`, `CampoTexto.tsx`, css; `acervo` (R5); tests.

- [ ] **Step 1: Failing tests:** `revisão: barra fixa e conteúdo com respiro embaixo` (R1: Reprovar · Aprovar e
  anterior/próximo numa `ActionBar` fixa no celular, ação principal por último; `main` com `padding-bottom` da
  altura da barra); `bolinhas: seletor Vídeo 3 de 22` (R2: fileira rolável, alvos de 44 px); `textos sem símbolo
  nem emoji` (R3: "Anterior", "Outra versão", "Reescrever com o Staffy", "Aprovar", "Reprovar"); `bloco Postar com
  salvar e copiar` (R4); `acervo: Baixar e Descartar` (R5).
- [ ] **Step 2–4:** RED → implementar → `npx vitest run src/app/app/sessao src/app/app/acervo` PASS.
- [ ] **Step 5: Commit** `fix(app): revisão com Aprovar e Reprovar sempre à mão`

### Task 6: Acervo, Agenda e Avulso (A1–A6)

**Files:** `acervo/_componentes/Painel.tsx`, filtros do Acervo; `agenda/_componentes/AgendaVista.tsx`,
`VisaoSemana.tsx`; `sessao/_componentes/FormAvulso.tsx`; tests.

- [ ] **Step 1: Failing tests:** `aprovação diz a base` (A1: "100% dos revisados" ou "2 de 52"); `filtros numa
  fileira` (A2: `data-rolavel`, sem quebra); `período: Escolher datas` (A3); `agenda: celular sem visão no endereço
  abre no Dia; com ?visao=semana fica na Semana` (A4) e `evento da semana com 44 px` ; `legenda junta riscado` (A5);
  `avulso sem a opção de curtos` (A6).
- [ ] **Step 2–4:** RED → implementar → `npx vitest run src/app/app/acervo src/app/app/agenda src/app/app/sessao` PASS.
- [ ] **Step 5: Commit** `fix(app): Acervo, Agenda e Avulso mais claros`

### Task 7: Mais e Espaço (M1–M4)

**Files:** `mais/_componentes/TestesDosAparelhos.tsx` + card do botão, `LinkAgenda.tsx`, `mais/aparelho/page.tsx`,
`espaco/page.tsx`, TabBar/nav (marcar "Mais" em `/app/espaco`); tests.

- [ ] **Step 1: Failing tests:** `um card só para os testes do aparelho` (M1); `passos da agenda numerados` (M2);
  `voltar para Mais com 44 px` (M3: botão `secondary`); `card Espaço no Mais com o uso` e `aba Mais ativa em
  /app/espaco` (M4).
- [ ] **Step 2–4:** RED → implementar → `npx vitest run src/app/app/mais src/app/app/espaco src/app/app/_componentes` PASS.
- [ ] **Step 5: Commit** `fix(app): Mais com Espaço e testes num lugar só`

### Task 8: Conferência no preview

- [ ] **Step 1:** suíte inteira (app em 3 partes + `test/`), `tsc`, `eslint`; Victor: `npm run build`, push do `ux-17`.
- [ ] **Step 2:** varredura (`varredura-ux.js`) nas 13 telas × 390/834/1280 no preview: zero "vaza"/"rola"; "toque"
  só nos casos aceitos (link em frase, 834 sem toque). Olhar de cada tela; corrigir o que aparecer (commit
  `fix(app): conferência visual da revisão de UX`).
- [ ] **Step 3:** Victor e Vanessa olham os textos no preview; trocas pedidas entram antes do merge.
