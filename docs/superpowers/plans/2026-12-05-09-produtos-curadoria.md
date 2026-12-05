# Aba Produtos, Curadoria e Estúdio — plano de implementação (09)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aba Produtos (lista/grade, página do produto, cadastro com descrição e fotos e curadoria da IA em segundo plano com aviso), Estúdio com "Produtos" no lugar de "Programar", e o Histórico vira a Curadoria com a etapa de cada gravação.

**Architecture:** Uma regra só de etapa (`lib/produtos/etapas.ts`) calcula a etapa de cada sessão e de cada produto a partir de um resumo por sessão vindo do banco (`resumo_sessoes`, RLS de quem pede); Produtos, página do produto e Curadoria usam essa regra. A curadoria da IA roda na Vercel depois da resposta (`after()` do Next 16) com o cliente admin, grava em `roteiros` e manda push. Fotos do produto vão para o R2 pela rota da Vercel (o app reduz antes).

**Tech Stack:** Next.js 16 (App Router, `after`), React 19, Supabase (SQL + RLS, testes `~/dbtest.sh`), R2, web-push, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-09-produtos-curadoria-design.md` (+ rascunho aprovado `2026-12-05-09-produtos-mockups.html`)

**Branch:** `produtos-09` (a partir da 08c).

## Global Constraints

- Etapas da sessão (exatamente uma): preparando/pronto → **Curadoria**; gravando/bruto → **Gravação**; gravado sem vídeo da edição atual ou com edição andando → **Edição**; tem vídeo pendente → **Revisão**; senão → **Finalizado** (independe de ter postado).
- Placar: "N produzidos · A aprovados · P postados · faltam postar F" (F = aprovados − postados). Na linha da Curadoria: "N · A aprov. · P post. · faltam F".
- Filtros de produto: Todos · Sem curadoria · Para gravar · Em edição · Para revisar · Finalizados. Filtros da Curadoria: Andando (padrão) · Curadoria · Gravação · Edição · Revisão · Finalizados · Todos.
- Nichos: Moda, Beleza, Fitness, Casa, Livros, Outro. Módulo de tamanhos obrigatório só em **Moda e Fitness**.
- Copy fixa: "Iniciar curadoria", "Continuar curadoria", "★ curadoria profunda", "Seu Staffy está montando a curadoria do zero pra você.", push pronto "A curadoria da <produto> está pronta ✨", push falha "Não consegui montar a curadoria da <produto>. Toque para tentar de novo ou fazer você mesma.", placeholder da descrição "Ex.: calça pantalona de alfaiataria, cintura alta com elástico atrás, tecido que não amassa, cores preta, bege e marrom, veste do 36 ao 46, R$ 89 no TikTok Shop.", botões "Criar e montar a curadoria com a IA", "Criar e fazer a curadoria eu mesma", "Criar e copiar a curadoria", "Tentar de novo com a IA", "Fazer eu mesma".
- IA nunca sobrescreve roteiro existente; `montando` há mais de 5 min = falhou. Rota da IA em segundo plano com `maxDuration = 120`.
- Fotos: até 3, lado maior 1600 px JPEG, chave `c/<creator>/produtos/<produto>/<foto>.jpg`, lidas só por `/api/media/foto/<id>` com o RLS de quem pede.
- Mentora só lê; operador faz tudo da creator; nada de segredo no front. Componentes ≤ 350 linhas.

## Review Focus

1. Dois toques em "Criar…" ou "Tentar de novo com a IA" → um produto e uma geração só (Task 9: `iniciarCuradoriaIa` recusa se `montando` < 5 min; Task 10: botão trava enquanto envia).
2. Ela fecha o app logo depois de criar → a geração termina, o roteiro fica no produto e o push chega (Task 9: teste com `after` falso que roda depois da resposta).
3. Produto sem sessão e com amostra "tenho" (o recém-criado) → aparece em Produtos como "Sem curadoria"/"Para gravar" (Task 1 e Task 6).
4. Sessão com todos os vídeos reprovados, ou validada sem nada a postar → Finalizado, e a contagem por etapa soma o total (Task 1).
5. Foto de outra creator pelo link `/api/media/foto/<id>` → 404 (Task 8).

---

### Task 1: Regra das etapas e do placar

**Files:** Create `app/src/lib/produtos/etapas.ts`, `app/src/lib/produtos/etapas.test.ts`

**Interfaces:**
- Produces:
  - `type Etapa = "curadoria" | "gravacao" | "edicao" | "revisao" | "finalizado"`; `ROTULO_ETAPA: Record<Etapa, string>` = Curadoria, Gravação, Edição, Revisão, Finalizado.
  - `interface ResumoSessao { id: string; produtoId: string | null; status: string; criadaEm: string; teste: boolean; naLixeira: boolean; tipo: string; andando: boolean; total: number; pendentes: number; aprovados: number; postados: number; ganchos: number; ganchosFeitos: number }` (total/pendentes/aprovados/postados = da edição atual; ganchos = do roteiro da sessão).
  - `etapaDaSessao(s: ResumoSessao): Etapa`; `placar(xs: Pick<ResumoSessao,"total"|"aprovados"|"postados">[]): { produzidos: number; aprovados: number; postados: number; faltam: number }`; `resumoDaEtapa(s: ResumoSessao): string` ("4 de 16 ganchos", "bruto enviado", "30 vídeos · 0 revisados", "30 · 28 aprov. · 25 post. · faltam 3").
  - `type FiltroProduto = "todos" | "sem_curadoria" | "para_gravar" | "em_edicao" | "para_revisar" | "finalizados"`; `etapaDoProduto(p: { temRoteiro: boolean }, sessoes: ResumoSessao[]): FiltroProduto` (usa a sessão mais recente não-teste e fora da lixeira).
  - `type FiltroCuradoria = "andando" | Etapa | "todos"`; `filtrarSessoes(xs: ResumoSessao[], f: FiltroCuradoria, verTestes: boolean): ResumoSessao[]` (mais recente primeiro); `contarEtapas(xs: ResumoSessao[]): Record<Etapa, number>` (sem testes nem lixeira).
- [ ] **Step 1: Testes:** cada status cai na etapa certa (preparando, pronto, gravando, bruto, gravado+andando, gravado sem vídeos, validando com pendente, validado com 0 pendentes e 0 postados → finalizado, todos reprovados → finalizado); `placar([{total:30,aprovados:28,postados:25}])` → `{30,28,25,3}`; `resumoDaEtapa` do finalizado = "30 · 28 aprov. · 25 post. · faltam 3"; produto sem sessão e sem roteiro → `sem_curadoria`, com roteiro → `para_gravar`; última sessão em curadoria → `para_gravar`; `contarEtapas` soma o número de sessões contáveis; "andando" exclui finalizado.
- [ ] **Step 2:** `npx vitest run src/lib/produtos` → FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(app): regra única das etapas (curadoria → finalizado) e o placar`.

### Task 2: Nichos novos e tamanhos só em Moda e Fitness

**Files:** Modify `app/src/lib/preparacao/produtos.ts`, `app/src/lib/preparacao/roteiro.ts`, `app/src/lib/ia/prompts.ts`; tests `roteiro.test.ts`, `prompts.test.ts`

**Interfaces:**
- Produces: `NICHOS = ["Moda", "Beleza", "Fitness", "Casa", "Livros", "Outro"] as const`; `temTamanhos(nicho: string): boolean` (Moda, Fitness).
- [ ] **Step 1: Testes:** `juntarRoteiroIa(..., {nicho:"Livros"})` sem módulo "Tamanhos (obrigatório)"; Moda e Fitness com; `roteiroDoBanco` idem; `promptRoteiro` de Livros não fala em tamanhos.
- [ ] **Step 2–4:** FAIL → trocar os `!== "Beleza"` por `temTamanhos` → `npx vitest run src/lib/preparacao src/lib/ia` PASS.
- [ ] **Step 5: Commit** `feat(app): nichos Casa, Livros e Outro; tamanhos só em Moda e Fitness`.

### Task 3: Banco — resumo por sessão

**Files:** Create `supabase/migrations/20261211000100_resumo_sessoes.sql`, `supabase/tests/99_resumo_sessoes.test.sql`; Modify `app/src/lib/supabase/database.types.ts`

**Interfaces:**
- Produces: `resumo_sessoes(p_creator uuid) RETURNS TABLE (id uuid, produto_id uuid, status text, criada_em timestamptz, teste boolean, na_lixeira boolean, tipo text, andando boolean, total int, pendentes int, aprovados int, postados int, ganchos int, ganchos_feitos int)` — `SECURITY INVOKER` (RLS de quem chama), `STABLE`, `search_path=''`. Edição atual = vídeos do último job (por `created_at`) que tem vídeo visível; sem job com vídeo, os vídeos sem job. Vídeos visíveis = não deletados, fora da lixeira, status ≠ barrado. `andando` = job na_fila/processando. `ganchos` = `jsonb_array_length(roteiro->'ganchos')` da sessão; `ganchos_feitos` = quantos `feitos` com chave de gancho marcados (`config/roteiro` como hoje no app; ver `lib/preparacao/regras.ts`).
- [ ] **Step 1: Teste SQL:** creator com 3 sessões (curadoria, gravado com job andando, validado com 30 vídeos: 28 aprovados, 25 postados, 2 reprovados, 1 barrado, 1 na lixeira) → contagens certas; edição antiga não conta; dona de outra creator → 0 linhas.
- [ ] **Step 2–4:** `~/dbtest.sh` FAIL → migração → todos PASS; tipos atualizados; `tsc` 0.
- [ ] **Step 5: Commit** `feat(banco): resumo_sessoes para as etapas da Curadoria e dos Produtos`.

### Task 4: "Preparação" vira "Curadoria" nas telas

**Files:** Modify `lib/preparacao/links.ts`, `app/app/sessao/_componentes/Preparando.tsx`, `RoteiroGravacao.tsx`, `Preparacao.tsx`, `app/app/sessao/nova/page.tsx`, `app/app/_componentes/CampoProduto.tsx`, `FichaCompromisso.tsx` + testes que citam os textos

- [ ] **Step 1: Testes:** `linkPreparacao` → rótulos "Iniciar curadoria" e "Continuar curadoria" (curto "Continuar"/"Iniciar"); Preparando mostra "Abrindo a curadoria de Vestido…"; RoteiroGravacao "Voltar para a curadoria"; Preparacao mostra "★ curadoria profunda".
- [ ] **Step 2–4:** FAIL → trocar só os textos (nomes internos e status ficam) → `npx vitest run src/app src/lib` PASS.
- [ ] **Step 5: Commit** `feat(app): a etapa de montar o roteiro se chama Curadoria`.

### Task 5: Navegação e topo do Estúdio

**Files:** Modify `app/app/_componentes/Casca.tsx` (+ teste), `app/app/_componentes/HojeCliente.tsx` (+ `estudio.test.tsx`)

- [ ] **Step 1: Testes:** a barra tem Estúdio, Produtos, Agenda, Acervo, Mais nessa ordem e Produtos vai para `/app/produtos` (ativo em `/app/produtos/...`); o topo do Estúdio tem o link "Produtos" (`/app/produtos`) e "+ Compromisso", e não tem "Programar".
- [ ] **Step 2–4:** FAIL → implementar (`Secao` ganha `"produtos"`, ícone do design system) → PASS.
- [ ] **Step 5: Commit** `feat(app): aba Produtos na barra e botão Produtos no Estúdio`.

### Task 6: Aba Produtos (`/app/produtos`)

**Files:** Create `app/app/produtos/page.tsx`, `app/app/produtos/_componentes/ProdutosCliente.tsx`, `CartaoProduto.tsx`, `produtos.css`, `produtos.test.tsx`; `lib/produtos/consultas.ts` (server), `lib/produtos/lista.ts` (+ teste)

**Interfaces:**
- Consumes: `etapaDoProduto`, `placar`, `resumo_sessoes`.
- Produces: `interface ProdutoDaLista { id: string; nome: string; nicho: string; fotoUrl: string | null; etapa: FiltroProduto; selo: string; resumo: string; criadoEm: string }`; `montarLista(produtos, amostras, roteiros: Set<string>, resumos: ResumoSessao[]): ProdutoDaLista[]` (entra quem tem amostra "tenho" ou sessão; sem testes; ordem: mais recente atividade primeiro); `consultasProdutos(creatorId): Promise<{ produtos, amostras, roteiros, resumos }>`. Foto: 1ª foto enviada (`/api/media/foto/<id>`) senão a capa escolhida/aprovada como hoje (`/api/media/capa/<videoId>`).
- [ ] **Step 1: Testes:** `montarLista` — produto recém-criado com "tenho" e sem roteiro → `sem_curadoria`, selo "Sem curadoria"; finalizado → selo "Finalizado · faltam postar 3"; para revisar → "Para revisar · 30". Tela: alterna lista/grade (lembra no `localStorage` `cs-produtos-vista`, com try/catch), busca por nome, filtros com contagem, "+ Novo" leva a `/app/produtos/novo`, cartão leva a `/app/produtos/<id>`; grade usa 2/3/4 colunas por CSS.
- [ ] **Step 2–4:** FAIL → implementar → PASS; eslint; tsc.
- [ ] **Step 5: Commit** `feat(app): aba Produtos em lista e grade, com busca e filtros por etapa`.

### Task 7: Página do produto (`/app/produtos/[id]`)

**Files:** Create `app/app/produtos/[id]/page.tsx`, `_componentes/PaginaProduto.tsx`, `SecaoCuradoria.tsx`, `SecaoBrutosEdicoes.tsx`, `EditarProduto.tsx`, testes; `lib/produtos/pagina.ts` (+ teste); Modify `lib/preparacao/montagem.ts` (rota `/api/produtos/editar`: nome e nicho)

**Interfaces:**
- Consumes: Tasks 1, 3, 6; `edicoes()` do Acervo; `EscolhaNivel` não é usada aqui (mandar abre a sessão).
- Produces: `paginaDoProduto(...)` → `{ cabecalho, marcas: { tenho: boolean; gravado: boolean }, placar, etapa: Etapa | null, curadoria: { ganchos, modulos, ctas, origem: "ia"|"banco"|"similar"|"voce"|null, ideias: string[], estadoIa: "montando"|"pronta"|"falhou"|null }, abrirCuradoriaHref: string | null, brutos: {id,nome,duracaoS,criadoEm,sessaoId}[], edicoes: { titulo: "Sessão N do <produto>" + " · PRO MAX"?, enviadaEm, videos, revisados, href }[] }`. `abrirCuradoriaHref` = sessão do produto em Curadoria, senão `/app/sessao/nova?produto=<id>`.
- [ ] **Step 1: Testes:** cabeçalho, marcas (✓ Tenho / ✓ Gravado), faixa da etapa, placar somando as edições, "Ideias da IA" (contexto do roteiro), estado `montando` mostra a frase do Staffy, `falhou` mostra "Tentar de novo com a IA" e "Fazer eu mesma" (sem roteiro), `montando` há 6 min vira falhou; brutos com ▶ Ver (`/api/media/bruto/<id>`) e "Mandar para edição" só na sessão em bruto (leva à sessão); edições "Sessão 1 da Regata · PRO MAX · 04/12 · 30 vídeos · 0 revisados" com "Revisar" (`/app/sessao/<id>?edicao=<job>`); "Textos" leva a `/app/acervo?parte=editados&sessao=<id>`; mentora não vê botões de ação; editar nome/nicho salva.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Commit** `feat(app): página do produto com curadoria, brutos, edições e placar`.

### Task 8: Fotos do produto

**Files:** Modify `lib/r2/cliente.ts` (+ `guardar`), `lib/r2/chaves.ts` (+ `chaveFotoProduto`), `lib/media/rota.ts` + `lib/media/deps.ts` (tipo `foto`); Create `lib/produtos/fotos.ts` (rota), `app/api/produtos/fotos/route.ts`, `lib/produtos/reduzir.ts` (cliente) + testes

**Interfaces:**
- Produces: `R2.guardar(chave: string, corpo: Uint8Array, tipo: string): Promise<void>`; `chaveFotoProduto(creatorId, produtoId, fotoId): string`; `POST /api/produtos/fotos` (multipart `produtoId`, `foto` image/jpeg ≤ 2 MB) → `{ id }`, guarda em `produtos.dados.fotos: {id, chave}[]` (máx. 3 → 409 `limite`), mentora 403; `GET /api/media/foto/<id>` acha a foto pelo `dados.fotos` com o RLS de quem pede; `reduzirImagem(f: File, lado = 1600): Promise<Blob>` (canvas, JPEG 0,85).
- [ ] **Step 1: Testes:** rota guarda e devolve id; 4ª foto → 409; não-JPEG ou > 2 MB → 400; mídia de foto de outra creator → 404 (Review Focus 5); `reduzirImagem` mantém proporção (teste com canvas falso).
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Commit** `feat(app): fotos do produto no R2`.

### Task 9: Curadoria da IA em segundo plano

**Files:** Create `lib/produtos/curadoriaIa.ts` (+ teste), `app/api/produtos/curadoria/route.ts`; Modify `lib/ia/claude.ts` (imagens), `lib/ia/prompts.ts` (`promptRoteiro` com `descricao`), `lib/avisos/` (envio direto)

**Interfaces:**
- Consumes: `chamarClaude`, `promptRoteiro`, `juntarRoteiroIa`, `roteiroDoBanco`, `pushReal`, `registrar_pedido_ia`.
- Produces:
  - `chamarClaude(modelo, prompt, limiteMs, maxTokens, imagens?: { tipo: "image/jpeg"; base64: string }[])`.
  - `iniciarCuradoriaIa(deps, { produtoId, userId, creatorId }): Promise<"ok" | "ja_tem" | "montando" | "limite">` — confere, marca `dados.curadoria_ia = { estado: "montando", desde }`, agenda `deps.depois(() => gerarCuradoriaIa(...))`.
  - `gerarCuradoriaIa(deps, ...)` — lê descrição e até 3 fotos (R2), chama o Claude (`ANTHROPIC_MODEL_ROTEIRO`), `juntarRoteiroIa`; sucesso → `gravarRoteiro(…, "ia", …)` (admin), estado `pronta`, push "A curadoria da <produto> está pronta ✨" (url `/app/produtos/<id>`); falha → estado `falhou` + push de falha; nunca grava se já houver roteiro. Push vai para as donas da creator e para quem pediu.
  - `POST /api/produtos/curadoria` `{ produtoId, de: "ia" | "eu" }` → `ia`: 202 com `iniciarCuradoriaIa`; `eu`: grava `roteiroDoBanco` (origem banco) se não houver roteiro; `maxDuration = 120`.
- [ ] **Step 1: Testes:** responde 202 antes da geração (o `depois` falso guarda a função e só roda depois); geração ok grava roteiro com descrição e fotos no pedido e manda 1 push por inscrição; erro do Claude → `falhou` + push de falha, sem roteiro; segundo pedido com `montando` há 1 min → `montando` (não agenda); com `montando` há 6 min → agenda de novo; produto com roteiro → `ja_tem`; `de: "eu"` grava o do banco.
- [ ] **Step 2–4:** FAIL → implementar (`deps.depois` = `after` do `next/server` na rota) → PASS.
- [ ] **Step 5: Commit** `feat(app): curadoria da IA em segundo plano com aviso no iPhone`.

### Task 10: Produto novo

**Files:** Create `app/app/produtos/novo/page.tsx`; Modify `app/app/sessao/_componentes/ProdutoNovo.tsx` (vira o formulário completo; o `CampoProduto` da agenda continua usando), `lib/preparacao/montagem.ts` (`novo` aceita `descricao` ≤ 1000)

- [ ] **Step 1: Testes:** sem parecido aparece "Descreva o produto" com o placeholder exato e "Fotos (opcional)"; com parecido somem e o botão é "Criar e copiar a curadoria"; "Criar e montar a curadoria com a IA" faz POST novo → fotos (uma por vez, reduzidas) → `/api/produtos/curadoria {de:"ia"}` → vai para `/app/produtos/<id>`; "Criar e fazer a curadoria eu mesma" usa `{de:"eu"}`; botões travam enquanto envia (Review Focus 1); nicho com as 6 opções; na agenda, criar produto continua devolvendo o produto para a ficha.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Commit** `feat(app): produto novo com descrição, fotos e curadoria da IA`.

### Task 11: Curadoria no Estúdio (antigo Histórico)

**Files:** Create `app/app/_componentes/CuradoriaEstudio.tsx`, `FolhaEtapa.tsx`, `curadoria.css`, teste; Modify `app/app/page.tsx` (usa `resumo_sessoes` no lugar do Histórico); Delete o uso de `Historico.tsx` (arquivo fica até a limpeza, sem import)

**Interfaces:**
- Consumes: Tasks 1 e 3.
- [ ] **Step 1: Testes:** título "Curadoria"; faixa com contagem por etapa; filtro padrão "Andando" esconde finalizados; caixa mostra 20 e carrega mais 20 quando o sentinela aparece (IntersectionObserver falso); linha com resumo e selo; tocar abre a folha com a faixa e o botão do próximo passo (Curadoria → "Continuar curadoria" `/app/sessao/<id>`; Gravação → "Gravar" ou, em bruto, "Enviar o bruto"; Edição → "Ver andamento da edição"; Revisão → "Revisar"; Finalizado → "Postar" se faltar postar, senão "Ver vídeos" `/app/acervo?parte=editados&sessao=<id>`) e "Ver produto"; "Mostrar sessões de teste" continua.
- [ ] **Step 2–4:** FAIL → implementar → `npx vitest run src/app` PASS; eslint; tsc.
- [ ] **Step 5: Commit** `feat(app): Curadoria no Estúdio com a etapa de cada gravação`.

### Task 12: Documentação

- [ ] Atualizar `docs/architecture.md` (seção 09) e o PRODUCT.md (glossário: Curadoria = etapa de montar o roteiro; curadoria profunda = análise de virais do Victor). Commit `docs: 09 na arquitetura e no glossário`.
