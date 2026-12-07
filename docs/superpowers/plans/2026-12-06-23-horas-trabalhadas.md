# 23 — Horas trabalhadas: plano

> Execução nativa (superpowers:executing-plans). Spec: docs/superpowers/specs/2026-12-06-23-horas-trabalhadas-design.md

**Goal:** registrar e mostrar as horas trabalhadas (curadoria, gravação, revisão) na Agenda e no Estúdio.
**Architecture:** tabela `trabalho` + RPC `bater_ponto` (B); intervalos já guardados na sessão para o passado e para a
gravação no app Câmera (A); regra pura em `lib/trabalho/blocos.ts`; leitura em `lib/trabalho/consultas.ts`.

## Global Constraints
- Inatividade 10 min; trecho de gravação sem ponto ≤ 3 h; fuso America/Sao_Paulo; só a dona registra.
- Rótulos: "Trabalhado", "feito", "aproximado", "curadoria", "gravação", "revisão". Duração "3 h 20 min", "45 min".

## Review Focus
1. Bloco que atravessa a meia-noite divide entre os dias.
2. Sessão com ponto e com intervalos guardados não conta duas vezes a mesma etapa.
3. Operador/mentora abrindo a gravação não soma horas.
4. Aba escondida (celular bloqueado) não bate ponto na curadoria/revisão.
5. Compromisso ligado à sessão não duplica o bloco no Dia.

### Task 1: banco — `trabalho` e `bater_ponto`
- Migração `20261215000100_trabalho.sql`: tabela (id, creator_id, sessao_id, etapa ∈ curadoria|gravacao|revisao,
  inicio, fim), RLS leitura `minhas_creators()`, sem escrita direta; `bater_ponto(p_sessao uuid, p_etapa text)
  returns boolean` DEFINER: false se não é a dona; estende o último bloco (mesma sessão e etapa, fim ≥ now()−10 min)
  ou abre (now()−1 min, now()).
- Teste `supabase/tests/124_trabalho.test.sql`: estende, abre novo após 11 min, operador não registra, mentora não lê
  de outra creator.

### Task 2: regra pura `lib/trabalho/blocos.ts`
- `blocosDaSessao(s: SessaoTempo, pontos: Ponto[], agora): Bloco[]` (ponto manda por etapa; sem ponto → intervalos
  guardados sem pausas, aproximado; gravação sem ponto → rec, mesmo depois da estreia, cap 3 h).
- `porDia(blocos, de, ate): Record<dia, {total, curadoria, gravacao, revisao}>`; `duracao(ms): string`.
- Testes em `blocos.test.ts` cobrindo o Review Focus 1–2.

### Task 3: leitura `lib/trabalho/consultas.ts` + ponto no cliente
- `trabalhoDoPeriodo(creatorId, de, ate)` lê sessões com tempos que tocam o período e os pontos.
- `usePonto(sessaoId, etapa, { exigeToque })` (cliente): a cada 60 s, aba visível e (toque nos últimos 10 min ou
  sem exigência) → `POST /api/sessao/ponto`. Ligado em Preparacao (curadoria; gravação pelo app/roteiro) e Revisao.
- Testes do hook (fake timers) e da rota.

### Task 4: Agenda
- Dia: blocos "feito" e "Trabalhado"; compromisso com sessão ganha "feito · duração". Semana/Mês: total por dia e do
  período. Testes em agenda.test.tsx.

### Task 5: Estúdio "Esta semana" com horas + "Continuar gravação" no planejamento
