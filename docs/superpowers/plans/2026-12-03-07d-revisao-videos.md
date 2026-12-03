# Revisão, vídeos e aviso de espaço (07d) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Revisão dos vídeos editados (porte do protótipo), aba Vídeos com "Postei" e data, cartões no Estúdio, e aviso de espaço com Liberar espaço (salvar no iPhone e apagar brutos só com a confirmação da dona).

**Architecture:** Regras puras em `lib/revisao/` (com teste dourado contra o protótipo); funções do banco para cada mudança com papel e etapa conferidos; rotas `POST /api/videos/<acao>` e `/api/espaco/<acao>`; medição diária do R2 na rotina de limpeza, com notificação pelos avisos do 07b1; telas na sessão (revisão), `/app/videos`, `/app/espaco` e cartões no Estúdio.

**Tech Stack:** Next.js 16, React 19, Supabase (RLS + funções), Zod 4, Vitest + Testing Library, testes SQL (`~/dbtest.sh`), R2 (S3 API).

**Spec:** `docs/superpowers/specs/2026-12-03-07d-revisao-videos-design.md`

## Global Constraints

- Branch `revisao-07d` (sobre `main`).
- Textos dos vídeos no formato do protótipo: `textos.{headline|legenda|hashtags} = { hist: string[], i: number, alts?: string[] }`.
- Etapas da sessão: `gravado` → `validando` (Iniciar revisão, `tempos.val_ini`) → `validado` (Concluir, `tempos.val_fim`, `config.videos_aprovados/videos_reprovados`). Depois de `validado`, revisar continua permitido sem mudar de etapa.
- Reprovar exige motivo (texto não vazio, até 500 caracteres).
- Postei: só vídeo aprovado; data `YYYY-MM-DD` gravada como `YYYY-MM-DDT12:00:00-03:00` em `postado_em`; `null` desmarca.
- Liberáveis: brutos `enviado`, fora da lixeira, de sessões `validado` sem nenhum vídeo `pendente` nem `reprovado` e com o job `pronto`; só a **dona** apaga (`na_lixeira_em`), operador só lê.
- Aviso de espaço: limite `LIMITE_ESPACO_GB` (padrão 10), alerta acima de 80%, notificação no máximo 1 por creator a cada 7 dias, só para a dona.
- Salvar no iPhone: vídeo → `navigator.share({ files })` com fallback para `/api/media/video/<id>?baixar=1`; bruto → sempre `/api/media/bruto/<id>?baixar=1`.
- Toda mudança de vídeo vira evento do DNA (`eventos`, tipos `editar|trocar|ia|aprovar|reprovar|voltar|postado`).
- Textos em português do Brasil.

## Review Focus

1. Duas abas/aparelhos revisando a mesma sessão: aprovar em um e editar texto no outro não apagam um ao outro (escrita por campo, não o vídeo inteiro) — teste na Task 2.
2. "Postei" perto da meia-noite / fuso: a data mostrada é a escolhida, nunca o dia anterior — teste na Task 1.
3. Sessão com vídeo reprovado depois de liberada a lista: o bruto some da lista na hora e `liberar` recusa no servidor — teste na Task 2 e 4.
4. Falha ao salvar uma mudança (sem internet): a tela mostra "não salvo" e tenta de novo; nada é perdido nem duplicado — teste na Task 5.
5. iPhone sem `navigator.share` com arquivos (ou cancelado pela pessoa): cai no download, sem erro — teste na Task 6.

---

### Task 1: Regras da revisão — `lib/revisao/regras.ts` (com dourado)

**Files:** Create `app/src/lib/revisao/regras.ts`, `regras.test.ts`, `__dourado__/prototipo.cjs` (cópia literal de `creatoros/produto/app/app.js` linhas 496–498 e 580, mais um embrulho que expõe `fTrocar/fAnterior/fSalvar/irProx` com `savePost/render/toast` de mentira — como o `__dourado__` do 07b2).

**Interfaces — Produces:**
```ts
export type Campo = "headline" | "legenda" | "hashtags";
export interface Slot { hist: string[]; i: number; alts?: string[] }
export interface VideoRev { id: string; status: "pendente" | "aprovado" | "reprovado"; textos: Partial<Record<Campo, Slot>> }
export type EventoTexto = { campo: Campo; acao: "trocar" | "editar" | "ia"; antes: string; depois: string };
export function trocar(s: Slot): { slot: Slot; evento?: Omit<EventoTexto, "campo">; semOpcao?: true }
export function anterior(s: Slot): Slot
export function editar(s: Slot, v: string): { slot: Slot; evento?: Omit<EventoTexto, "campo"> }
export function comIA(s: Slot, texto: string): { slot: Slot; evento: Omit<EventoTexto, "campo"> }
export function atual(s?: Slot): string
export function proximoPendente(vs: VideoRev[], idx: number): number | null
export function contagens(vs: VideoRev[]): { aprovados: number; reprovados: number; pendentes: number }
export function copiarLegenda(v: VideoRev): string          // legenda + "\n\n" + hashtags
export function dataDoPost(dia: string): string              // "2026-12-03" → "2026-12-03T12:00:00-03:00"
export function diaDoPost(iso: string): string               // volta "2026-12-03" no fuso de São Paulo
```
- [ ] **Step 1: Failing tests:** dourado — sequências de trocar/anterior/editar no protótipo e aqui dão os mesmos `hist/i` e eventos (incluindo "sem mais opções" → `semOpcao`); `proximoPendente` pula aprovados e reprovados e devolve `null` no fim; `contagens`; `copiarLegenda` com hashtags; `dataDoPost("2026-12-03")` e `diaDoPost("2026-12-03T02:30:00Z")` → `"2026-12-02"` (23h30 em SP) e `diaDoPost(dataDoPost("2026-12-03")) === "2026-12-03"`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** commit `feat(07d): regras da revisão`.

### Task 2: Banco — funções da revisão, do postado e do espaço

**Files:** Create `supabase/migrations/20261206000100_revisao.sql`, `supabase/tests/93_revisao.test.sql`; Modify `app/src/lib/supabase/database.types.ts`.

**Interfaces — Produces (SECURITY INVOKER salvo indicado; papel conferido por `privado.minhas_creators_escrita()`):**
- `revisar_video(p_video uuid, p_status text, p_motivo text, p_tempo_ms int) returns void` — status `aprovado|reprovado|pendente`; reprovado exige motivo; grava evento `aprovar|reprovar|voltar`; soma `tempo_revisao_ms`.
- `textos_video(p_video uuid, p_campo text, p_slot jsonb, p_evento jsonb) returns void` — troca só `textos->p_campo` (jsonb_set), grava o evento.
- `postar_videos(p_videos uuid[], p_em timestamptz) returns int` — só aprovados; `null` desmarca; evento `postado` por vídeo; devolve quantos mudaram.
- `iniciar_revisao(p_sessao uuid) returns void` (gravado → validando, `tempos.val_ini`); `concluir_revisao(p_sessao uuid) returns void` (validando → validado, `val_fim` + contagens em `config`).
- Tabela `public.espaco_uso (creator_id uuid null, bytes bigint, medido_em timestamptz)` (null = total do bucket); `public.creators.aviso_espaco_em timestamptz`.
- `brutos_liberaveis(p_creator uuid) returns table(id uuid, sessao_id uuid, produto text, nome text, tamanho bigint, criado_em timestamptz)` (regra do Global Constraints; leitura para dona e operador).
- `liberar_brutos(p_ids uuid[]) returns bigint` — **só dona** da creator; recusa id fora de `brutos_liberaveis`; põe `na_lixeira_em`; devolve bytes.
- [ ] **Step 1: Failing test** `93_revisao.test.sql`: dona e operador revisam, mentora e de fora não; reprovar sem motivo falha; textos de um campo não apagam outro (aprovar + textos em sequência mantêm os dois); postar não-aprovado não muda; postar com data e desmarcar; iniciar/concluir com contagens; `brutos_liberaveis` exclui sessão com reprovado/pendente e job não pronto; `liberar_brutos` pelo operador falha, pela dona passa e soma bytes, id não liberável falha.
- [ ] **Step 2:** `bash ~/dbtest.sh` → ✗. **Step 3:** migração. **Step 4:** ✓. **Step 5:** tipos + commit `feat(07d): funções da revisão, do postado e do espaço`.

### Task 3: Rotas dos vídeos — `/api/videos/<acao>`

**Files:** Create `app/src/lib/revisao/rotas.ts`, `deps.ts`, `cliente.ts`, `rotas.test.ts`, `app/src/app/api/videos/[acao]/route.ts`.

**Interfaces — Produces:** ações `revisar {videoId, status, motivo?, tempoMs}`, `textos {videoId, campo, slot, evento?}`, `postar {videoIds: uuid[1..200], dia: "YYYY-MM-DD" | null}`, `iniciar {sessaoId}`, `concluir {sessaoId}`, `ia {videoId, campo}` (usa a IA do 07b2 com as regras do protótipo, linha 505, e devolve `{ texto }`; conta no limite de 30/h). Cliente: `salvarRevisao`, `salvarTextos`, `postar`, `iniciarRevisao`, `concluirRevisao`, `pedirIA` (cada uma lança em falha). Mentora 403; check_violation → 409.
- [ ] **Step 1: Failing tests:** cada ação 200 e chama a dep certa (postar converte o dia com `dataDoPost`); Zod recusa extra/motivo enorme/dia inválido; mentora 403; erro de etapa 409; `ia` monta o pedido com a regra do campo e devolve o texto.
- [ ] **Step 2–5:** FAIL → implementar → PASS → commit `feat(07d): rotas da revisão e do postado`.

### Task 4: Espaço — medição, aviso e rotas `/api/espaco/<acao>`

**Files:** Modify `app/src/lib/r2/cliente.ts` (+`listarTamanhos(prefixo): Promise<{ chave: string; bytes: number }[]>` via ListObjectsV2 paginado), `app/src/app/api/cron/limpeza/route.ts`; Create `app/src/lib/espaco/medir.ts`, `rotas.ts`, `deps.ts`, testes; `app/src/app/api/espaco/[acao]/route.ts`.

**Interfaces — Produces:** `medirEspaco(deps, agora): Promise<{ total: number; porCreator: Record<string, number> }>` (agrupa por `c/<creator>/`); `avisarEspaco(deps, agora)` → push para a dona de cada creator com liberáveis quando total > 80% do limite e `aviso_espaco_em` < agora − 7 dias (mensagem "Seu espaço está quase cheio" / "Libere os vídeos brutos que já foram editados.", url `/app/espaco`); rotas `listar` (→ `{ usadoBytes, limiteBytes, brutos }`) e `liberar {ids}` (→ `{ bytes }`).
- [ ] **Step 1: Failing tests:** `listarTamanhos` pagina (2 páginas de XML falso); `medirEspaco` soma por creator; aviso só acima de 80%, só para dona, não repete antes de 7 dias; rotas: operador lista e não libera (403), dona libera.
- [ ] **Step 2–5:** FAIL → implementar → PASS → commit `feat(07d): medição do espaço e aviso para liberar brutos`.

### Task 5: Tela da revisão na sessão

**Files:** Create `app/src/app/app/sessao/_componentes/revisao/Revisao.tsx`, `CampoTexto.tsx`, `revisao.css`, `revisao.test.tsx`; Modify `app/src/app/app/sessao/[id]/page.tsx` (carrega os vídeos da sessão), `Preparacao.tsx` (etapa `gravado` com vídeos, `validando`, `validado` → `Revisao`; sem vídeos continua `Mandado`).

**Interfaces — Consumes:** Task 1 (regras), Task 3 (cliente). **Produces:** `Revisao({ sessao, videos, podeEditar })`.

Comportamento: "N vídeos prontos" + "Iniciar revisão" (gravado); cronômetro "Revisão" em `validando`; bolinhas; player com capa; campos com ◀, Trocar/Próxima ▶, Editar, ✨ IA, Copiar ("versão i/n"); "Copiar legenda + hashtags"; "Salvar no iPhone" (Task 6); "Aprovar ✓" → próximo pendente; "Reprovar ✗" pede motivo; reprovado/aprovado → "Voltar para pendente"; "Concluir revisão". Cada mudança salva na hora; falha → "não salvo · tentar de novo" e reenvia em ordem; tempo por vídeo somado ao trocar de vídeo.
- [ ] **Step 1: Failing tests:** iniciar chama `iniciarRevisao`; aprovar salva e pula para o próximo pendente; reprovar sem motivo não salva; trocar/anterior/editar salvam só aquele campo com o evento; IA adiciona versão; copiar legenda + hashtags; falha ao salvar mostra "não salvo" e "tentar de novo" reenvia; concluir chama `concluirRevisao` e mostra as contagens.
- [ ] **Step 2–5:** FAIL → implementar → PASS → commit `feat(07d): revisão dos vídeos na sessão`.

### Task 6: Salvar no iPhone e aba Vídeos

**Files:** Create `app/src/lib/revisao/salvar.ts` (+test), `app/src/app/app/videos/_componentes/{Videos.tsx,Postei.tsx,videos.test.tsx}`, `app/src/lib/revisao/consultas.ts`; Modify `app/src/app/app/videos/page.tsx`.

**Interfaces — Produces:** `salvarNoIphone(v: { id: string; nome: string }, deps?): Promise<"compartilhado" | "baixado" | "cancelado">` (busca o arquivo pela rota de mídia, `navigator.canShare({ files })` → `share`; `AbortError` = cancelado; sem suporte → `location.href = ?baixar=1`); `videosDaCreator(creatorId)` (aprovados, agrupados por sessão, com `postado_em`, capa, headline atual); `Videos({ grupos })` com filtros Não postados (padrão)/Postados/Todos, "Salvar", "Postei" (modal de data, hoje padrão, `<input type="date">`), "Postado dd/mm ✎" (trocar ou desmarcar), "Marcar todos como postados" por gravação, toque abre detalhes (textos + copiar).
- [ ] **Step 1: Failing tests:** `salvarNoIphone` com share ok / cancelado / sem share; filtros; Postei com data trocada chama `postar([id], "2026-12-01")`; desmarcar chama `postar([id], null)`; marcar todos da gravação; vazio "Nenhum vídeo para postar".
- [ ] **Step 2–5:** FAIL → implementar → PASS → commit `feat(07d): aba Vídeos com postado e salvar no iPhone`.

### Task 7: Estúdio e Liberar espaço

**Files:** Create `app/src/app/app/espaco/page.tsx`, `_componentes/LiberarEspaco.tsx`, test; Modify `app/src/app/app/page.tsx`, `_componentes/HojeCliente.tsx`, `lib/estudio/hoje.ts` (+`faltaPostar(videos)`), teste do Estúdio.

**Interfaces — Consumes:** Task 4 (rotas espaço), Task 6 (`salvarNoIphone` só para vídeo; bruto usa link de download). **Produces:** cartões "Para revisar" (link para a sessão mais antiga com pendentes), "Falta postar: N" (→ `/app/videos`), aviso fixo de espaço (quando a última medição > 80%, só para dona/operador); `LiberarEspaco` com barra usado/limite, lista (produto, data, nome, tamanho, maiores primeiro), "Salvar no iPhone" por bruto, marcar, "Apagar os marcados" → confirmação com o total → `liberar`; texto "o espaço volta em até 30 dias"; operador vê sem os controles de apagar.
- [ ] **Step 1: Failing tests:** `faltaPostar`; cartões aparecem/somem; Liberar: salvar abre o download do bruto, apagar pede confirmação e chama `liberar` com os marcados, operador não vê "Apagar".
- [ ] **Step 2–5:** FAIL → implementar → PASS → commit `feat(07d): Estúdio com falta postar e tela Liberar espaço`.

### Task 8: Fechamento

- [ ] `bash ~/dbtest.sh`, `npx vitest run`, `npx tsc --noEmit -p .`, `npx eslint src`, `timeout 175 npm run build`, `npm run -s check:bundle`; `docs/architecture.md` (revisão, vídeos, espaço); `LIMITE_ESPACO_GB` em `docs/setup.md`; revisão final (opus) + uma rodada de correções; Victor: push + `db push --remote` (staging) e conferência no preview com os vídeos migrados.
