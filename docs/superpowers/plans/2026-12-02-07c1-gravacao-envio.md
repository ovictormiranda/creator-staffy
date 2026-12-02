# Plano 07c1: gravar como hoje, subir o bruto, avulso e vídeo único — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Da preparação concluída até "Mandado para edição", sem AirDrop: escolher como gravar (no 07c1, "vendo o roteiro em outra tela"), consultar o roteiro com marcações que aparecem nos outros aparelhos, subir o bruto do iPhone com retomada, mandar para edição; mais avulso, vídeo único e a lista "Brutos para editar" do operador.

**Architecture:** A sessão continua no formato do protótipo e no redutor do 07b2: novas ações portadas do protótipo (`iniciarGravacao`, `voltarPrep`, `voltarGravacaoDoBruto`) com testes dourados. O salvamento com versão passa a aceitar as etapas até `bruto`, com transições conferidas no banco; "Mandar para edição" e "Marcar como editado" são funções do banco. A tela da sessão (`Preparacao`) escolhe a vista pela etapa; a vista de gravação busca a versão nova a cada 5 s. O envio usa a biblioteca do plano 06 (`enviarArquivo`), um arquivo de cada vez.

**Tech Stack:** Next.js 16, React 19, Supabase (RLS, funções SQL), Zod 4, Vitest + Testing Library, Postgres embutido, Screen Wake Lock API, biblioteca de envio do plano 06, Taste Skill (conferência visual).

**Spec:** `docs/superpowers/specs/2026-12-02-07c1-gravacao-envio-design.md` (aprovado em 02/12).

## Global Constraints

- Etapas: `preparando` → `pronto` → `gravando` → `bruto` → `gravado`. Transições aceitas pelo salvamento: `preparando`↔`pronto`, `pronto`→`gravando`, `gravando`→`preparando`, `gravando`↔`bruto` (e ficar na mesma). `bruto`→`gravado` só por `mandar_para_edicao`.
- Pedido de edição: `jobs` (nasce `na_fila`); um por sessão enquanto `na_fila` ou `processando`; "Marcar como editado" leva a `pronto` com `terminado_em`.
- Envio: biblioteca e rotas do plano 06; `iniciar` só aceita sessão em `bruto` ou `gravado` (com pedido na fila); um arquivo de cada vez; `.mov`/`.mp4` até 5 GB.
- Avulso no formato do protótipo: `tipo = avulso`, `config.pedido = {o_que: {cortes, audio, textos, curto}, obs}` (padrão: os três primeiros `true`, `curto` `false`), `config.produto_nome` livre quando sem produto; nasce em `bruto`.
- Palavras-chave do roteiro (como no protótipo): "CENÁRIO N", "GANCHO", "MÓDULO", "FINAL"; teclas lembradas no topo: CENÁRIO 1, 2…, GANCHO, MÓDULO, FINAL, DE NOVO, ESSA É A BOA. Vídeo único: cenas na ordem, sem palavras-chave.
- Textos pt-BR do DESIGN.md (você, verbos nos botões, sem emoji, sem exclamação). Um destaque acid por tela. Alvos de 44 px. 390/834/1280, claro e escuro. Mentora só vê.
- Textos fixos: "Deixe o app aberto até terminar."; dica da Fototeca: "Escolha o vídeo pelo app Arquivos. Se ele está na Fototeca, abra o vídeo no app Fotos → Compartilhar → Salvar em Arquivos. Escolher pela Fototeca envia uma cópia com qualidade menor."

## Review Focus

1. Ela fecha o app no meio de um envio de 2 GB, volta e escolhe o mesmo arquivo → continua de onde parou; a tela mostra o arquivo pela metade com "Escolha o mesmo arquivo para continuar". Teste na Task 6.
2. "Mandar para edição" com dois toques ou em dois aparelhos → um pedido só. Teste na Task 1.
3. Ela marca takes no iPad enquanto o iPhone está aberto na gravação → o iPhone mostra as marcações em até ~5 s, sem perder o que ele mesmo marcou. Teste na Task 4.
4. Voltar para a preparação e gravar de novo → o cronômetro da gravação continua de onde parou, não zera. Teste na Task 2.
5. Mentora nas telas de gravação e envio → vê, não marca, não envia, não manda. Testes nas Tasks 1, 5 e 6.

---

### Task 1: Banco — etapas da gravação, mandar para edição, marcar como editado

**Files:** Create `supabase/migrations/20261204000100_gravacao.sql`, `supabase/tests/90_gravacao.test.sql`; Modify `app/src/lib/supabase/database.types.ts`.

**Interfaces — Produces:**
- `salvar_sessao` (mesma assinatura) com as transições do Global Constraints; transição fora da lista → exceção `check_violation`.
- `public.mandar_para_edicao(p_sessao uuid) RETURNS uuid` — INVOKER: `FOR UPDATE` na sessão; se já há pedido `na_fila`/`processando` da sessão, devolve o id dele (e marca `gravado` se ainda `bruto`); senão exige etapa `bruto`, ≥1 bruto `enviado` vivo e nenhum `enviando` vivo, cria o pedido (`jobs`), marca `gravado` e devolve o id.
- `public.marcar_editado(p_job uuid) RETURNS void` — DEFINER, `search_path=''`: exige o `creator_id` do pedido em `privado.minhas_creators_escrita()`; só de `na_fila` → `pronto`, `terminado_em = now()`.
- [ ] **Step 1: Teste que falha** (`90_gravacao.test.sql`): `pronto`→`gravando`→`bruto`→`gravando`→`preparando` passam; `preparando`→`gravando` e `pronto`→`bruto` falham; mandar sem bruto falha; com um bruto `enviando` falha; com um `enviado` cria o pedido e marca `gravado`; chamar de novo devolve o mesmo id (Review Focus 2); mentora não manda nem marca editado; operador marca editado → `pronto`; quem não é membro não marca; o laço do `30_endurecimento` continua verde.
- [ ] **Step 2:** `~/dbtest.sh` → FAIL. **Step 3:** migração. **Step 4:** PASS. **Step 5: Commit** (`feat(db): etapas da gravação e pedido de edição`).

### Task 2: Ações da gravação (portadas do protótipo)

**Files:** Modify `app/src/lib/preparacao/acoes.ts`, `acoes.test.ts`, `__dourado__/prototipo.cjs` (acrescenta `app.js:142-151` e `etMs`).

**Interfaces — Produces:** `Acao` ganha `{t:"gravar", agora}` (pronto→gravando; `rec_ini` na primeira vez, senão pausa `[rec_fim, agora]` e `rec_fim=null`), `{t:"voltarPrep", agora}` (gravando→preparando, como `voltarPrep`), `{t:"terminei", agora}` (gravando→bruto, `rec_fim`), `{t:"aindaGravando", agora}` (bruto→gravando, como `voltarGravacaoDoBruto`), `{t:"feito", k: string}` (alterna `feitos[k]`, sem evento), `{t:"cena", i, texto}` (edita `beats[i].o_que`, evento `editar` `sessao.beats` `<id>#<i>`); `pausar`/`retomar` passam a valer para a etapa atual (`prep` em preparando, `rec` em gravando); `tempoGravacao(s, agora): number` (como `etMs(s,'rec')`).
- [ ] **Step 1: Testes que falham:** dourados de `gravar`→`voltarPrep`→`finalizar`→`gravar` (cronômetro da gravação continua, Review Focus 4), `terminei`→`aindaGravando`; `feito` alterna; `cena` gera evento; `gravar` fora de `pronto` não muda nada; `pausar` em `gravando` mexe em `pausas.rec`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5: Commit** (`feat(preparacao): ações da gravação`).

### Task 3: Rotas — mandar, editado, avulso, ler; envio só na etapa certa

**Files:** Modify `app/src/lib/preparacao/rotas.ts`, `rotas.test.ts`, `deps.ts`, `app/src/lib/upload/rotas.ts`, `rotas.test.ts`, `deps.ts`.

**Interfaces — Produces:** `tratarSessao` ganha `"mandar"` {id} → `mandar_para_edicao` → `{jobId}` (erro do banco → 409 `{erro:"sem_bruto"}`); `"editado"` {jobId} → `marcar_editado` → `{ok:true}`; `"avulso"` {produtoId?: uuid, nome?: 3–120, pedido: {o_que:{cortes,audio,textos,curto}: boolean, obs ≤ 500}} (exige produtoId ou nome) → cria a sessão `avulso` em `bruto` na creator atual → `{id}`; `"ler"` {id} → `{sessao: LinhaConflito}` ou 404. Mentora → 403 em `mandar`, `editado`, `avulso`. Upload: `DepsUpload.sessaoComEscrita` devolve também `status` e `pedidoNaFila: boolean`; `iniciar` responde 409 `{erro:"etapa"}` fora de `bruto` ou de `gravado` com pedido na fila.
- [ ] **Step 1: Testes que falham:** mandar repassa e traduz o erro em 409; avulso sem produto e sem nome → 400; avulso com nome → cria com `config.pedido` e `produto_nome`; mentora → 403; `ler` devolve a linha; upload `iniciar` com sessão `preparando` → 409; `gravado` sem pedido na fila → 409; `bruto` → 200.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5: Commit** (`feat(preparacao): mandar para edição, avulso e leitura`).

### Task 4: Atualização entre aparelhos

**Files:** Modify `app/src/lib/preparacao/useSalvamento.ts`, `useSalvamento.test.ts`.

**Interfaces — Produces:** opção `atualizarCadaMs?: number`; com ela, enquanto a aba está visível, sem nada na fila e nada em voo, chama `/api/sessao/ler` e, se `updated_at` mudou, troca base e tela pela versão nova (mantendo as `pausas` deste aparelho, como no conflito); hook devolve também `recarregar(): Promise<void>`.
- [ ] **Step 1: Testes que falham:** com 5000 ms, outra versão com um take marcado aparece depois de 5 s; com uma ação na fila, não busca (o salvamento resolve); aba escondida não busca; versão igual não muda nada; Review Focus 3.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5: Commit** (`feat(preparacao): atualização entre aparelhos`).

### Task 5: Como gravar e roteiro para consultar

**Files:** Create `app/src/app/app/sessao/_componentes/ComoGravar.tsx`, `RoteiroGravacao.tsx`, `gravacao.test.tsx`; Modify `Preparacao.tsx` (vista pela etapa; `Cronometro` mostra "Preparando" ou "Gravando"; pausa/retoma a etapa atual; `atualizarCadaMs: 5000` em `gravando`), `preparacao.test.tsx` (pronto agora mostra "Como você vai gravar?"), `preparacao.css`; Delete `Concluida.tsx`.

**Interfaces:** `ComoGravar` — "Preparação concluída em mm:ss", "Como você vai gravar?", uma opção "Vendo o roteiro em outra tela" (descrição: "Leia no iPad ou no computador e grave no app Câmera. No fim, você sobe o vídeo por aqui.") → `gravar`; "Voltar e ajustar". `RoteiroGravacao` — topo com cronômetro, A−/A+ (0.8–1.9, passo 0.15, só neste aparelho), "Voltar para a preparação" (com confirmação), faixa das teclas; por cenário de `plano(s)`: "Ao chegar aqui, diga “CENÁRIO N”."; grupos "Diga “GANCHO” antes de cada um", "Diga “MÓDULO”", "Diga “FINAL”"; cada take é um botão `aria-pressed` com rótulo, texto, headline, ação e "ver vídeo de referência"; vídeo único: "Cenas, nesta ordem" sem palavras-chave; "Terminei de gravar" (acid) → `terminei`. Mentora: sem botões, takes só leitura.
- [ ] **Step 1: Testes que falham:** pronto mostra "Como você vai gravar?" e escolher leva ao roteiro com "Gravando"; tocar no G2 marca e salva `feitos.g2`; A+ aumenta a letra; "Terminei de gravar" leva ao envio; único mostra as cenas sem "GANCHO"; mentora não marca (Review Focus 5); voltar para a preparação pede confirmação e leva à preparação.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5: Commit** (`feat(estudio): escolher como gravar e roteiro para consultar`).

### Task 6: Enviar o bruto e mandar para edição

**Files:** Create `app/src/app/app/sessao/_componentes/EnvioBruto.tsx`, `Mandado.tsx`, `envio.test.tsx`, `app/src/lib/preparacao/brutos.ts` (cliente: `listarBrutos(sessaoId)` via `/api/sessao/brutos`), and `tratarSessao` ação `"brutos"` {id} → `{brutos: {id, nome, tamanho, status, ordem}[]}` (vivos, por `ordem`); Modify `Preparacao.tsx`, `rotas.ts`/`rotas.test.ts`.

**Interfaces:** `EnvioBruto` — título "Envie o bruto" (avulso: "Envie o vídeo"); dica da Fototeca; `<input type=file accept="video/quicktime,video/mp4,.mov,.mp4" multiple>` atrás de "Escolher no app Arquivos"; lista dos brutos do servidor + escolhidos agora, cada um com estado (Enviado / Enviando 37% / Pela metade: "Escolha o mesmo arquivo para continuar" / Falhou: "Tentar de novo"), "Tirar da lista" para os não enviados (cancelar no servidor); envia um de cada vez com `enviarArquivo` (`ordem` = posição); Wake Lock durante o envio (sem suporte: segue sem) e "Deixe o app aberto até terminar."; "Mandar para edição" (acid) só com tudo enviado e ≥1, confirmando a montagem ("Montagem: mesmo cenário" — ou o pedido, no avulso) → `/api/sessao/mandar` → `Mandado`; "Ops, ainda estou gravando" (não no avulso) → `aindaGravando`. `Mandado` — "Mandado para edição", resumo (arquivos, tamanho, gravação mm:ss), "Os vídeos aparecem em Revisar quando ficarem prontos.", "Adicionar outro arquivo" (reabre o envio enquanto o pedido está na fila).
- [ ] **Step 1: Testes que falham:** escolher 2 arquivos envia um depois do outro e mostra o progresso; bruto `enviando` vindo do servidor aparece como "Pela metade" e escolher um arquivo de mesmo nome e tamanho continua (Review Focus 1); "Mandar para edição" desabilitado com um arquivo pela metade; mandar chama a rota e mostra "Mandado para edição"; 409 `sem_bruto` mostra "Termine de enviar os arquivos antes de mandar."; mentora não vê escolher nem mandar (Review Focus 5); Wake Lock pedido durante o envio e solto no fim.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5: Commit** (`feat(estudio): enviar o bruto e mandar para edição`).

### Task 7: Avulso e vídeo único

**Files:** Create `app/src/app/app/avulso/page.tsx`, `app/src/app/app/sessao/_componentes/FormAvulso.tsx`, `CenasUnico.tsx`, `avulso.test.tsx`; Modify `HojeCliente.tsx` (botão "Enviar vídeo avulso" ao lado de Programar, para quem escreve), `app/src/app/app/sessao/[id]/page.tsx` (único deixa de ser aviso: abre `Preparacao`), `Preparacao.tsx` (único em `preparando` → `CenasUnico`).

**Interfaces:** `FormAvulso` — Produto (Select dos produtos + "Sem produto / outro" que mostra "Nome do produto"), "O que fazer" (4 Checkbox com os textos do protótipo: "Cortar pausas, erros e repetições", "Melhorar o áudio (volume e ruído)", "Headline, legenda e 5 hashtags", "Também tirar 1–2 cortes curtos sem fala"), "Observações", "Criar e escolher o vídeo" → `/api/sessao/avulso` → `/app/sessao/<id>` (já em `bruto`, abre o envio). `CenasUnico` — formato, "Como gravar", cenas com Editar (→ `cena`), "Começar a gravar" (→ `finalizar` e depois `gravar`).
- [ ] **Step 1: Testes que falham:** avulso sem produto exige o nome; criar manda o pedido com os três primeiros marcados; único abre as cenas e editar uma cena muda o texto e salva; "Começar a gravar" no único leva ao roteiro com as cenas.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5: Commit** (`feat(estudio): vídeo avulso e vídeo único`).

### Task 8: Entradas pela etapa e Brutos para editar

**Files:** Modify `app/src/lib/agenda/periodo.ts` (`ItemAgenda.sessaoStatus: string | null`), `consultas.ts`, `json.ts`, `app/src/lib/preparacao/links.ts` (rótulo pela etapa), `app/src/lib/estudio/hoje.ts` (`emPreparo` vale até `bruto`, devolve `{id, status}`), `HojeCliente.tsx`; Create `app/src/app/app/mais/_componentes/BrutosParaEditar.tsx`, `app/src/lib/preparacao/fila.ts` (server-only: `brutosParaEditar(creatorId)` = pedidos `na_fila` com sessão, produto, data, montagem/pedido e brutos enviados), testes em `periodo.test.ts`, `entradas.test.tsx`, `mais.test.tsx`; Modify `app/src/app/app/mais/page.tsx`.

**Interfaces:** rótulos: preparando/pronto "Continuar a preparação"; gravando "Continuar a gravação"; bruto "Enviar o bruto"; gravado em diante "Ver a sessão" (no "Seu dia": "Continuar", "Gravando", "Enviar", "Ver"). `BrutosParaEditar` (só operador): por pedido, produto · data · montagem ou pedido do avulso, links "Baixar" (`/api/media/bruto/<id>?baixar=1`) e "Marcar como editado" (→ `/api/sessao/editado`, some da lista).
- [ ] **Step 1: Testes que falham:** gravação em `bruto` mostra "Enviar o bruto"; card do produto com sessão em `gravando` mostra "Continuar a gravação"; operador vê a lista com Baixar e Marcar como editado; dona e mentora não veem a lista.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5: Commit** (`feat(estudio): entradas pela etapa e brutos para editar`).

### Task 9: Conferência, staging, prod (Victor, com aprovação) e documentação

1. `make check` (partes: `~/dbtest.sh`, lint, typecheck, vitest, build, `check:bundle`).
2. Revisão final do ramo (revisor no modelo mais capaz) e uma rodada de correções.
3. Staging: push da branch, `db push --remote`. Preview com a Taste Skill (390/834/1280, claro e escuro): preparar → como gravar → roteiro no computador e no celular ao mesmo tempo (marcações aparecem) → terminei → enviar um vídeo pequeno pelo Arquivos (e interromper e retomar) → mandar → aparece em Brutos para editar → baixar → marcar como editado; avulso; vídeo único.
4. Victor testa no iPhone com um bruto real. **Aprovação**; prod: backup, `db push --remote` no prod, relink staging, merge na `main`.
5. Docs: `docs/architecture.md` (gravação e envio), `docs/setup.md` (brutos para editar até o plano 08), roteiro (07c1 feito; 07c2 próximo, com o teste de compatibilidade antes).
