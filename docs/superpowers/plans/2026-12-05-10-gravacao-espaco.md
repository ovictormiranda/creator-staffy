# Tela de gravação com espaço entre os botões — plano de implementação (10)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menos toques errados na gravação pelo app: cenário no topo, bloco do roteiro só com o texto e seus ajustes (com lupas de tamanho), navegação numa barra acima da base.

**Architecture:** Só a tela `app/app/sessao/_componentes/gravar/`. Um módulo pequeno guarda o tamanho do texto no aparelho; os controles de cenário e de navegação saem do `BlocoRoteiro` para um componente novo (`Navegacao.tsx`) usado pelo `GravarPeloApp` (que está em 345 linhas, perto do limite de 350).

**Tech Stack:** Next.js 16, React 19, Vitest + Testing Library, CSS do app.

**Spec:** `docs/superpowers/specs/2026-12-05-10-gravacao-espaco-design.md`

**Branch:** `gravacao-10` (a partir do `main`).

## Global Constraints

- Alvos de toque com pelo menos 44 × 44 px e pelo menos 12 px entre eles.
- Lupas: 6 tamanhos, guardados no aparelho; no teleprompter a janela cresce junto (~5 linhas sempre).
- Nomes acessíveis de hoje não mudam: "Cenário anterior", "Próximo cenário", "Parte anterior", "Próxima parte", "Take anterior", "Próximo take", "Mais devagar", "Mais rápido", "Parado", "Teleprompter". Novos: "Diminuir texto", "Aumentar texto".
- Título do bloco: "<Parte> · <n> de <total>" (sem o cenário); topo: "Cenário <N>" entre as setas.
- Navegação (cenário, parte, take) apagada e desligada durante a gravação.
- Componentes ≤ 350 linhas; `npm run build` no Mac antes do push.

## Review Focus

1. Dedo entre dois botões vizinhos (barra de navegação, base, lupas) → nenhum toque no vizinho: confira no CSS os 44 px e os 12 px de espaço (jsdom não mede; checar à mão no iPhone).
2. Bloco arrastado lá para baixo → a barra de navegação continua tocável por cima dele (z-index da barra acima do bloco) (Task 2).
3. Gravando → cenário, parte e take apagados e sem efeito (Task 2: teste `disabled`).
4. Tamanho guardado estragado ou fora da lista → tamanho padrão; nos extremos a lupa correspondente desliga (Task 1).
5. Topo com "↑ enviando 12" e o controle de cenário numa tela estreita → não se sobrepõem (flex com quebra; checar à mão).

---

### Task 1: Lupas de tamanho do texto

**Files:** Create `app/src/lib/gravacao/tamanho.ts` (+ `tamanho.test.ts`); Modify `gravar/BlocoRoteiro.tsx`, `gravar/Teleprompter.tsx`, `gravar/gravar.css`, `gravar/bloco.test.tsx`

**Interfaces:**
- Produces: `ESCALAS = [0.9, 1, 1.15, 1.3, 1.5, 1.75] as const`; `TAMANHO_PADRAO = 1` (índice); `lerTamanho(): number` (índice; chave `cs-bloco-tam`; inválido → padrão); `guardarTamanho(i: number): void` (try/catch).
- [ ] **Step 1: Testes:** `lerTamanho` com `"3"` → 3, com `"9"`/`"x"`/vazio → 1; `bloco.test`: "Aumentar texto" muda `--bloco-escala` do bloco de 1 para 1.15 e guarda `"2"`; no índice 5 "Aumentar texto" fica `disabled`, no 0 "Diminuir texto" fica `disabled`; no teleprompter aparece o texto "Velocidade".
- [ ] **Step 2:** `npx vitest run src/lib/gravacao/tamanho.test.ts src/app/app/sessao/_componentes/gravar/bloco.test.tsx` → FAIL.
- [ ] **Step 3:** implementar. O bloco recebe `style={{ "--bloco-escala": ESCALAS[i] }}`; `.bloco-fala` e `.tele-janela` usam `calc(clamp(18px, 5vw, 24px) * var(--bloco-escala, 1))` (a janela é `7.5em`, cresce junto). Lupas ao lado de Parado / Teleprompter, rótulos visíveis "🔍−" e "🔍+". Teleprompter: linha `<span>Velocidade</span> − Pausar +`.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5: Commit** `feat(app): lupas para o tamanho do texto na gravação`.

### Task 2: Cenário no topo e barra de navegação

**Files:** Create `gravar/Navegacao.tsx`; Modify `gravar/BlocoRoteiro.tsx` (sai o `.bloco-ctl`, título sem o cenário), `gravar/GravarPeloApp.tsx`, `gravar/gravar.css`, `gravar/bloco.test.tsx`, `gravar/gravar.test.tsx`

**Interfaces:**
- Consumes: `Ida` de `BlocoRoteiro.tsx` (move para `Navegacao.tsx` e reexporta).
- Produces: `CenarioTopo({ cenario, gravando, aoIr }: { cenario: number; gravando: boolean; aoIr(a: Ida): void })`; `BarraNavegacao({ gravando, aoIr }: { gravando: boolean; aoIr(a: Ida): void })`. `BlocoRoteiro` perde `aoIr`.
- [ ] **Step 1: Testes:** `gravar.test`: o texto "Cenário 1" está no topo (fora da região "Roteiro") e a região mostra "Gancho · G1 de 2"; "Próximo take" leva a "Gancho · G2 de 2"; gravando, os 6 botões de navegação estão `disabled`; `bloco.test`: a região "Roteiro" não tem mais botões de navegação; os testes de hoje que procuram "Cenário 1 · Gancho · G1 de 2" passam a procurar "Gancho · G1 de 2".
- [ ] **Step 2:** `npx vitest run src/app/app/sessao/_componentes/gravar` → FAIL.
- [ ] **Step 3:** implementar. Topo: status à esquerda, `CenarioTopo` à direita (`flex-wrap`). `BarraNavegacao` numa faixa absoluta logo acima de `.gravar-base` (`bottom: calc(max(20px, env(safe-area-inset-bottom)) + 92px)`), `z-index: 5` (acima do bloco, que é 4), `display: flex; justify-content: space-between; gap: 12px`. Todo botão de navegação e da base com `min-width/min-height: 44px`. Apagados: `:disabled { opacity: .35 }`. Mover o `.gravar-aviso` para cima da barra.
- [ ] **Step 4:** `npx vitest run src/app/app/sessao/_componentes/gravar` → PASS; `npx eslint src/app/app/sessao/_componentes/gravar`; `npx tsc --noEmit`.
- [ ] **Step 5: Commit** `feat(app): cenário no topo e navegação numa barra própria na gravação`.

### Task 3: Documentação

- [ ] Uma linha em `docs/architecture.md` (seção "Gravar pelo app (07c2)"): cenário no topo, barra de navegação, lupas de tamanho (`cs-bloco-tam`). Commit `docs: 10 na arquitetura`.
