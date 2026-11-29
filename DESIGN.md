# DESIGN.md: contrato visual do Creator Staffy

Fonte de verdade dos tokens: `app/src/design-system/styles/tokens.css`. Componentes: `app/src/design-system/` (`import { Button } from "@/design-system"`). Mostruário vivo: `/design-system` (claro, escuro, 390/834/1280 px). Original de referência: `app/src/design-system/references/` (bundle, tipos, README e preview de cada componente).

## Princípios
- Espaço de trabalho calmo: muito off-white, texto em ink profundo e **um único destaque acid** no que importa agora.
- A página fica em `ground`; o conteúdo em cards `paper`. Texto `ink`, apoio `text-2`, metadados `muted`.
- `acid` é o único destaque: um StatCard de herói, **um** botão `accent` por tela, StepBadges ativos e chips "em uso". Nunca texto acid sobre paper; nunca mais que ~1/10 da tela.
- Painel de herói (um por tela), faixa de passos e TabBar do celular ficam em `panel`, com texto `on-panel`. Texto sobre acid é sempre `on-acid`.
- A escala `violet-*` é só para gráficos. `success` e `danger` só em variações e contadores, sempre com seta ou número ao lado.
- Nunca escreva hex: use token (`var(--ink)`, ou `bg-ink`/`text-ink` no Tailwind). Os dois temas usam os mesmos nomes.

## Temas
`data-theme="light" | "dark"` no `<html>` (sem atributo = claro). No escuro, `ink` vira quase branco: controles preenchidos com ink invertem. `acid` é igual nos dois. O `Teleprompter` é sempre escuro.

## Tipografia
Uma família: Satoshi 400, 500 e 700 (arquivos em `app/public/fonts`, `font-display: swap`; fallback Figtree → system-ui). Não use outros pesos. Escala: `display-xl` (o número herói da tela), `display`, `h1` (título da página), `h2` (títulos de card e KPI), `h3`, `body`, `body-sm`, `label`, `caption` (em `muted`), `eyebrow` (único texto em caixa alta). Títulos podem ter a primeira parte em 700 e o resto em 400: **Sua semana,** programada.

## Espaço e forma
Base de 4 px (`space-1`…`space-8`). Cards com `space-5` (herói `space-6`), grades com `space-4`, seções a `space-6`–`space-7`. Tudo arredondado: cards `radius-lg`, heróis `radius-xl`, botões/chips/busca/segmentos `radius-pill`, passos em círculo. Bordas: 1 px `line` + `shadow-card`; camadas flutuantes `shadow-float`. Sem bordas coloridas, sem gradientes.

## Estados e movimento
Hover escurece a borda para `muted` ou aplica `fill-subtle`. Segmento selecionado = `ink` com texto `paper`. Foco = contorno de 2 px `focus-ring` com 2 px de afastamento. Desabilitado = 45% de opacidade. Movimento discreto (150 ms em cor, borda, opacidade); o único loop é o spinner de "Gerando…"/"Carregando…", desligado com movimento reduzido.

## Responsivo e toque
- A raiz do app tem a classe `cs-frame` (já está no `<body>`): os componentes leem a largura dela (container queries).
- Até 719 px: celular, uma coluna, `TabBar` embaixo. De 720 a 1199 px: iPad, duas colunas onde ajudar, `NavSidebar collapse="auto"` como trilho de 80 px. A partir de 1200 px: desktop, `NavSidebar` completa. `VideoReviewPlayer` e `Teleprompter` põem o painel lateral ao lado a partir de 1000 px.
- Alvos de toque de pelo menos 44 px abaixo de 1200 px e em qualquer tela de toque: use `size="auto"` em `Button` e `IconButton`. `sm` (32 px) só em cards densos de desktop.
- No celular, a decisão principal fica numa barra fixa embaixo (`ActionBar` ou a do `VideoReviewPlayer`), com a ação principal por último.
- Nada de rolagem horizontal: palavras longas quebram; reticências só em nomes de arquivo.

## Textos (pt-BR)
Fale com a creator como "você". Frases curtas e simples; títulos com menos de oito palavras. Caixa de frase em tudo (só o `eyebrow` é maiúsculo). Botões são verbos: "Aprovar", "Usar este plano", "Copiar legenda + hashtags". Números à frente ("41% das views em 9 horas"), em formato brasileiro ("1,2 GB", "R$ 39"). Sem emoji e sem exclamação.

## Assinatura: passos
A fileira de discos numerados (`StepBadge`): discos `fill-subtle` para sequências comuns; discos `acid` sobre painel `ink` para "o jeito Creator Staffy". Use em fluxos, onboarding e rotinas.

## Ícones e logo
Use `Icon` (traço 1,5 px, grade de 20 px; 16 px em botões e campos, 18–20 px na navegação). Faltou um? Lucide com `strokeWidth={1.5}`. Ainda não há logo: o nome em Satoshi 700.

## Como criar um componente novo
1. Só tokens (cores, espaços, raios, sombras) e classes com prefixo `cs-` em `app/src/design-system/styles/components.css` (ou utilitários Tailwind ligados aos tokens).
2. Props tipadas, textos internos em pt-BR, `"use client"` só se tiver estado ou eventos; nada de `window`/`document` durante a renderização.
3. Teste: comportamento com Testing Library; se existir equivalente no original, teste de paridade com `expectSameMarkup`/`renderBoth` (`app/test/ds-oracle.ts`).
4. Exporte em `app/src/design-system/index.ts` e acrescente um exemplo (`data-ds-example`) na `/design-system`.

## Regras de uso que evitam erros
- `StreakBadge`: passe sempre `today` como data de calendário (`"AAAA-MM-DD"`), igual no servidor e no aparelho.
- `ScriptItemList`: todo item precisa de `id`. A lista guarda o próprio estado (não é controlada): grave as edições pelo `onChange` de cada item e a ordem pelo `onReorder`.
- `VideoReviewPlayer`: use `key={video.id}` ao trocar de vídeo (o estado de aprovação é interno), trate `onUndo` (desfazer aprovação/reprovação) e passe `onSave` (no iPhone, o atributo `download` com URL de outra origem abre o vídeo no Safari em vez de salvar).
- `VersionedField`/`ScriptItemCard`: nas telas, passe sempre `onGenerate`. Sem ele, os componentes criam uma versão de exemplo ("Nova versão: …"), útil só no mostruário.

## Diferenças conhecidas em relação ao original (a corrigir depois, de propósito)
Corrigidas no porte: datas do `StreakBadge` independentes do fuso; `ScriptItemList` com `id` obrigatório; `VideoReviewPlayer` com `onUndo`.

Mantidas agora só para a paridade com o design system v3:
- Textos internos em inglês: `StepBadge` ("Step N" no rótulo acessível), `InsightBanner` ("Dismiss"), `Heatmap` (legenda "Under 40%"/"Over 70%" e "Activity heatmap"), `WeekBoard` ("Nothing planned"), `NavSidebar` (ponto "new"), `SearchField` ("Search").
- `UploadDropzone` só recusa arquivo que não é vídeo quando recebe `accept="video/*"` explicitamente: passe sempre nas telas.
- `Stepper` usa `aria-valuemin`/`aria-valuemax` num campo de texto (aviso de acessibilidade do lint).
- `ProgressBar`: valores longos à direita (ex.: "22 de 30") quebram em duas linhas no desktop.
