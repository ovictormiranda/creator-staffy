# Edição PRO e Edição PRO MAX — plano de implementação (08c)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ao mandar para edição ela escolhe PRO (pipeline do 08a com cenário por tempo e revisor Claude) ou PRO MAX (agente Claude com as ferramentas e regras do protótipo), vendo o tempo de cada uma; o custo de cada edição fica no pedido.

**Architecture:** `jobs.nivel` ('pro' | 'pro_max') vem do app (mandar / editar de novo) e chega ao worker pelo `claim_job`. O fluxo normal sai de `job.py` para `normal.py`; o PRO ganha `cenarios.separar_por_tempo` (pontos de virada) e `revisor.revisar_itens` entre segmentar e planejar. O PRO MAX troca segmentar→montar por um agente (`promax/`) que trabalha numa pasta só do pedido com ferramentas do próprio worker (`staffy-worker ferramenta …`) e entrega `entrega/import.json` + mp4 + capas; o worker confere e publica pelo caminho de sempre.

**Tech Stack:** Python 3.12/uv (worker: ffmpeg, faster-whisper, numpy, opencv, httpx, boto3, anthropic, **claude-agent-sdk**, pydantic, pytest/ruff); SQL Supabase (`~/dbtest.sh`); Next.js 16 + React 19 + Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-08c-edicao-pro-promax-design.md`

**Branch:** `edicao-pro-08c` (já tem `main` com os fixes de 04/12).

## Global Constraints

- Saída igual ao 08a: 1080x1920, 30 fps, HEVC, −14 LUFS, AAC 48 kHz; bruto nunca alterado; Claude só pela API (nunca Claude Code do plano do Victor, nunca nada do Mac): JSON validado por pydantic nos pontos de decisão.
- Nada do 08c depende do Mac: sem caminhos `/Users`, sem `caffeinate` no caminho do agente, ferramentas do agente vêm do pacote do worker; `creatoros/` continua só leitura.
- Níveis: `pro` (padrão) e `pro_max`. Job antigo/sem nível = `pro`.
- Copy da escolha (exata): **Edição PRO** — "Cortes e montagem automáticos, com uma revisão da IA antes de montar."; **Edição PRO MAX** — "A IA edita trecho a trecho, como um editor, e confere cada vídeo."
- Limites do PRO MAX (configuráveis no `credentials.env`): `TETO_PROMAX_USD=5`, `TETO_PROMAX_MIN=120`, `TETO_PROMAX_TURNOS=400`. Estourou → publica o que já foi entregue **e** passou nas conferências, pedido em `precisa_ajuda` com o motivo.
- Aviso mensal: `LIMITE_IA_MES_USD=55` (≈ R$ 300). Só avisa o Victor (log do worker + cartão no Mais do operador); ela nunca é bloqueada.
- Arquivos do worker ≤ 350 linhas (`tests/test_file_size.py`); componentes do app ≤ 350 linhas (lint `max-lines`).
- Um pedido por vez no worker (não muda).

## Review Focus

1. Mandar de novo uma sessão que já tem pedido na fila com outro nível → fica o nível do pedido que já existe (não cria outro, não troca) — Task 1.
2. Revisor devolve item com tempo fora do bruto, id que não existe, ou corta a ordem da fala → entrada ignorada com aviso, o resto da revisão vale — Task 8.
3. Agente estoura o teto com 0 vídeos entregues → `precisa_ajuda` sem vídeos, motivo "PRO MAX parou: <teto>"; com alguns entregues → só os que passaram nas conferências — Task 13.
4. Agente pede comando fora da lista, caminho absoluto fora da pasta, `..` ou link simbólico que sai da pasta → negado pelo hook, e ele continua — Task 12.
5. `entrega/import.json` malformado, arquivo citado que não existe, vídeo que não é 1080x1920 ou dura < 10 s / > 120 s → aquele vídeo barrado com motivo, os outros seguem — Task 13.

---

### Task 1: Banco — nível do pedido e custo do mês

**Files:**
- Create: `supabase/migrations/20261210000100_nivel.sql`
- Create: `supabase/tests/98_nivel.test.sql`
- Modify: `app/src/lib/supabase/database.types.ts` (jobs.nivel; assinaturas novas de `mandar_para_edicao`, `reeditar_sessao`; `custo_ia_do_mes`)

**Interfaces:**
- Produces: `jobs.nivel text NOT NULL DEFAULT 'pro' CHECK (nivel IN ('pro','pro_max'))`; `mandar_para_edicao(p_sessao uuid, p_nivel text DEFAULT 'pro') RETURNS uuid`; `reeditar_sessao(p_sessao uuid, p_motivo text, p_nivel text DEFAULT NULL) RETURNS uuid` (NULL = nível do último pedido da sessão, senão 'pro'); `custo_ia_do_mes(p_creator uuid) RETURNS numeric` (só operador; soma `custo_ia_usd` dos jobs da creator criados desde o 1º dia do mês em `America/Sao_Paulo`).

- [ ] **Step 1: Testes SQL** em `98_nivel.test.sql` (mesmo estilo de `97_ajuda.test.sql`):
  - `mandar_para_edicao(s, 'pro_max')` cria job com `nivel='pro_max'`; sem 2º argumento → `'pro'`; `p_nivel='ultra'` → `check_violation`.
  - mandar de novo com job `na_fila` e outro nível → devolve o mesmo job, `nivel` inalterado.
  - `reeditar_sessao(s, 'cortou errado')` depois de um job `pro_max` → job novo `pro_max`; `reeditar_sessao(s, 'x y z', 'pro')` → `'pro'`.
  - `custo_ia_do_mes(c)` como operador = soma dos jobs do mês (um job do mês passado não entra); como dona → `insufficient_privilege`.
- [ ] **Step 2:** `~/dbtest.sh` → FAIL (função/coluna não existe).
- [ ] **Step 3: Migração.** `DROP FUNCTION` das assinaturas antigas e `CREATE` das novas (mesmo corpo + validação do nível antes de tudo; no INSERT do job grava `nivel`); `REVOKE/GRANT` iguais aos atuais (`mandar` → authenticated, INVOKER; `reeditar` DEFINER; `custo_ia_do_mes` DEFINER, `search_path=''`, `privado.opera_na_creator`).
- [ ] **Step 4:** `~/dbtest.sh` → todos os testes (00–98) PASS. Atualizar `database.types.ts` à mão (só os trechos acima); `cd app && npx tsc --noEmit -p .` → 0.
- [ ] **Step 5: Commit** `feat(banco): nível da edição no pedido e custo de IA do mês (08c)`.

### Task 2: App — níveis, tempo estimado e rotas

**Files:**
- Create: `app/src/lib/edicao/niveis.ts`, `app/src/lib/edicao/niveis.test.ts`
- Modify: `app/src/lib/preparacao/rotas.ts` (esquemas `mandar` e `reeditar` aceitam `nivel`), `app/src/lib/preparacao/deps.ts` (`p_nivel`), `app/src/lib/preparacao/brutos.ts` (`mandarParaEdicao(sessaoId, nivel)`), testes de rotas existentes

**Interfaces:**
- Produces: `type Nivel = "pro" | "pro_max"`; `NIVEIS: Record<Nivel, { nome: string; texto: string }>` (copy das Global Constraints); `minutosEstimados(nivel: Nivel, brutoS: number | null): number` — PRO: `max(10, round(2.2 × min))`; PRO MAX: `max(40, round(8 × min))`; sem duração: PRO 30, PRO MAX 60; `textoTempo(min: number): string` — `< 60` → `"Pronta em ~N min"`; `≥ 60` → arredonda a 5 min e escreve `"Pronta em ~1 h"` / `"Pronta em ~1 h 20 min"`; `mandarParaEdicao(sessaoId: string, nivel: Nivel)`; `DepsSessao.mandar(sessaoId: string, nivel: Nivel)`, `reeditar(sessaoId: string, motivo: string, nivel: Nivel | null)`.

- [ ] **Step 1: Testes** `niveis.test.ts`: `minutosEstimados("pro", 457) === 17`; `minutosEstimados("pro_max", 457) === 61`; `textoTempo(17) === "Pronta em ~17 min"`; `textoTempo(61) === "Pronta em ~1 h"`; `textoTempo(82) === "Pronta em ~1 h 20 min"`; `minutosEstimados("pro_max", 60) === 40`. Em `rotas.test.ts`: `mandar` com `{id, nivel:"pro_max"}` chama `deps.mandar(id, "pro_max")`; sem `nivel` → `"pro"`; `nivel:"x"` → 400.
- [ ] **Step 2:** `npx vitest run src/lib/edicao src/lib/preparacao` → FAIL.
- [ ] **Step 3:** Implementar; o `reeditar` sem `nivel` manda `null`.
- [ ] **Step 4:** mesmos testes → PASS; `npx tsc --noEmit -p .` → 0.
- [ ] **Step 5: Commit** `feat(app): níveis PRO e PRO MAX com tempo estimado nas rotas de mandar e reeditar`.

### Task 3: App — escolha do nível ao mandar e ao editar de novo

**Files:**
- Create: `app/src/app/app/sessao/_componentes/EscolhaNivel.tsx` (+ teste em `preparacao.test.tsx` ou arquivo novo `nivel.test.tsx`)
- Modify: `app/src/app/app/sessao/_componentes/EnvioBruto.tsx`, `app/src/app/app/acervo/_componentes/EditarDeNovo.tsx`

**Interfaces:**
- Consumes: `NIVEIS`, `minutosEstimados`, `textoTempo`, `mandarParaEdicao(sessaoId, nivel)` (Task 2).
- Produces: `<EscolhaNivel valor={Nivel} brutoS={number | null} aoMudar={(n: Nivel) => void} />` — `role="radiogroup"` com rótulo "Nível da edição", dois `radio` com nome, texto e tempo.

- [ ] **Step 1: Testes:** EnvioBruto mostra o grupo com "Edição PRO" marcado e "Pronta em ~17 min" para bruto de 457 s; escolher PRO MAX e tocar "Mandar para edição" faz POST `/api/sessao/mandar` com `{"id":…,"nivel":"pro_max"}`. EditarDeNovo começa no nível da edição anterior (prop `nivelAnterior`) e manda `nivel` no POST.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3:** Implementar. `brutoS` = soma de `duracao_s` dos brutos enviados (null se faltar). EditarDeNovo recebe `nivelAnterior` de quem o renderiza (último job da sessão; `JobA.nivel`, Task 4).
- [ ] **Step 4:** vitest dos componentes → PASS; eslint dos arquivos → 0.
- [ ] **Step 5: Commit** `feat(app): ela escolhe Edição PRO ou PRO MAX, com o tempo de cada uma`.

### Task 4: App — nível e custo à vista, aviso do mês para o operador

**Files:**
- Modify: `app/src/lib/acervo/tipos.ts` (`JobA.nivel: Nivel`, `JobA.custoIaUsd: number`), `app/src/lib/acervo/consultas.ts` (`COLUNAS_JOB` + `nivel, custo_ia_usd`), `app/src/lib/jobs/consultas.ts` e `JobEstado.tsx` (`JobDaSessao.nivel`), `app/src/lib/jobs/estado.ts` (`ETAPAS.agente = "editando com a IA"`, `ETAPAS.revisar = "revisando os cortes"`; grupos: `revisar` em "Montando a estratégia", `agente` em "Editando os vídeos"), `app/src/app/app/acervo/_componentes/Brutos.tsx`, `Editados.tsx`, `DetalhesTecnicos.tsx`, `app/src/app/app/mais/page.tsx` + `_componentes/GastoIa.tsx` (novo)

**Interfaces:**
- Consumes: `custo_ia_do_mes` (Task 1), `NIVEIS` (Task 2).
- Produces: rótulo curto `rotuloNivel(n: Nivel): "PRO" | "PRO MAX"` em `niveis.ts`.

- [ ] **Step 1: Testes:** Brutos com job `processando` `pro_max` 35% → "Em edição · PRO MAX · 35%"; Editados agrupa "Edição 2 · PRO MAX" (aria-label do grupo inclui o nível; edição sem job = sem rótulo); DetalhesTecnicos mostra "Custo de IA: US$ 3,42"; Mais do operador mostra "IA no mês: US$ 12,30 de US$ 55" e, acima do limite, "Passou do limite de IA do mês" (`role="status"`); dona não vê o cartão.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3:** Implementar. Limite lido de `LIMITE_IA_MES_USD` (env do servidor, padrão 55) só na página do Mais.
- [ ] **Step 4:** `npx vitest run src/app src/lib` → PASS; tsc 0; eslint 0.
- [ ] **Step 5: Commit** `feat(app): nível da edição na barra, nos Brutos e nos Editados; custo de IA por edição e no mês`.

### Task 5: Worker — fluxo normal fora do `job.py`, nível no job

**Files:**
- Create: `worker/src/staffy_worker/normal.py`
- Modify: `worker/src/staffy_worker/job.py`, `worker/src/staffy_worker/config.py`, `worker/src/staffy_worker/progresso.py`
- Test: `worker/tests/test_job.py` (os existentes seguem verdes), `worker/tests/test_config.py`

**Interfaces:**
- Produces: `fluxo_normal(sessao: dict, cfg: dict, brutos: list[dict], palavras: dict, audio: dict, origens: dict[str, Path], pasta: Pasta, deps: Deps, job: dict) -> Fluxo` (o bloco `if tipo == "normal":` de hoje, sem mudar comportamento; recebe o `_etapa` via `job`); `nivel_do_job(job: dict) -> Literal["pro","pro_max"]` (ausente/desconhecido = `"pro"`); `WorkerConfig` ganha `modelo_revisor="claude-sonnet-5-5"` (`ANTHROPIC_MODEL_REVISOR`), `modelo_agente="claude-sonnet-5-5"` (`ANTHROPIC_MODEL_AGENTE`), `teto_promax_usd=5.0`, `teto_promax_min=120`, `teto_promax_turnos=400`, `limite_ia_mes_usd=55.0` (envs das Global Constraints); `Deps` ganha `ia_revisor: object | None = None` (um `IA(cliente, cfg.modelo_revisor, cfg.modelo_revisor)` montado em `app.deps_reais`) e `cfg: WorkerConfig | None = None` (tetos do PRO MAX); `PESOS` ganha `"revisar": 2` (depois de `segmentar`) e `"agente": 60` (depois de `planejar`); `FATOR_PREVISAO_PROMAX = 8.0` e `Progresso.previsao(duracao_bruto_s, nivel="pro")`.

- [ ] **Step 1: Testes:** `test_config`: os 6 campos novos com padrões e leitura do env. `test_job`: `nivel_do_job({})=="pro"`, `nivel_do_job({"nivel":"pro_max"})=="pro_max"`. `test_progresso`: previsão PRO MAX de 457 s = 8 × 7,62 min.
- [ ] **Step 2:** `uv run pytest tests/test_config.py tests/test_job.py tests/test_progresso.py` → FAIL nos novos.
- [ ] **Step 3:** Mover o bloco para `normal.py`; `job.py` chama `fluxo_normal` e passa a previsão pelo nível.
- [ ] **Step 4:** `uv run pytest -q` (suíte toda, ~2 min) → PASS; `ruff check` e `ruff format --check` limpos; `test_file_size` verde.
- [ ] **Step 5: Commit** `refactor(worker): fluxo normal em normal.py; nível do pedido e tetos do PRO MAX na config`.

### Task 6: Worker — grupo de assunto no plano

**Files:**
- Modify: `worker/src/staffy_worker/itens.py`, `worker/src/staffy_worker/planejar.py`
- Test: `worker/tests/test_planejar.py`

**Interfaces:**
- Produces: `Item.grp: str | None = None` (JSON antigo sem `grp` continua lendo); no `planejar`, um vídeo nunca tem dois itens com o mesmo `grp` não nulo (vale para gancho × módulo × tamanho × CTA).

- [ ] **Step 1: Testes:** dois módulos `grp="cores"` (cenários A e B) e gancho comum → nenhum `Video.seq` tem os dois; gancho `grp="loja-z"` e CTA `grp="loja-z"` → o CTA escolhido é outro quando existe outro; `de_json` de item sem `grp` → `grp is None`.
- [ ] **Step 2:** pytest → FAIL.
- [ ] **Step 3:** No `pick`, filtrar candidatos cujo `grp` já está em `seq` (se sobrar nenhum, segue a regra de hoje).
- [ ] **Step 4:** `uv run pytest tests/test_planejar.py tests/test_job.py` → PASS.
- [ ] **Step 5: Commit** `feat(worker): assunto repetido não entra duas vezes no mesmo vídeo (grp)`.

### Task 7: Worker — cenário pelo ponto de virada no tempo

**Files:**
- Modify: `worker/src/staffy_worker/cenarios.py`, `worker/src/staffy_worker/normal.py`
- Test: `worker/tests/test_cenarios.py` (novo)

**Interfaces:**
- Produces: `viradas(X: np.ndarray, n: int) -> list[int]` — X = assinaturas em ordem de tempo (uma linha por item); devolve os `n−1` índices de início dos segmentos 2..n que minimizam a soma das distâncias L1 de cada item à média do seu segmento (programação dinâmica, segmentos com ≥ 1 item); `separar_por_tempo(itens: list[Item], n: int, quadro: Callable[[str, float], np.ndarray], avisos: list[str]) -> list[Item]` — ordena por `(fonte na ordem dos brutos, s)`, canto `A`, `B`… por segmento; segmento com 1 item só → aviso `"cenário com 1 item só: confira"`.

- [ ] **Step 1: Testes:** sequência sintética de 8 assinaturas (4 "sala", 4 "quarto", com o 2º item da sala parecido com quarto) → `viradas(X, 2) == [4]`; `separar_por_tempo` com 2 cenários deixa todos os itens antes da virada em `A` e depois em `B` (o k-means de hoje troca o item parecido); n=1 → tudo `A`; n maior que o nº de itens → cada item num cenário e aviso.
- [ ] **Step 2:** `uv run pytest tests/test_cenarios.py` → FAIL.
- [ ] **Step 3:** Implementar; em `normal.py`, quando `n_cen > 1` e ela não falou "CENÁRIO", usar `separar_por_tempo` em vez de `separar_cenarios` (que continua para o único). O desempate pelo Claude sai desse caminho.
- [ ] **Step 4:** `uv run pytest tests/test_cenarios.py tests/test_job.py` → PASS.
- [ ] **Step 5: Commit** `feat(worker): cenários pelo ponto de virada no tempo (mesmo cenário não mistura mais)`.

### Task 8: Worker — revisor Claude do PRO

**Files:**
- Create: `worker/src/staffy_worker/revisor.py`
- Modify: `worker/src/staffy_worker/transcrever.py` (`retranscrever`), `worker/src/staffy_worker/normal.py` (etapa `revisar` entre `segmentar` e `planejar`, só `nivel == "pro"`)
- Test: `worker/tests/test_revisor.py` (novo)

**Interfaces:**
- Consumes: `Item.grp` (Task 6), `IA.json` (existente; modelo = `cfg.modelo_revisor`).
- Produces:
  - `frases(palavras: list[Palavra], itens: list[Item], pausa_s: float = 0.6) -> list[dict]` — `{fonte, s, e, texto, em_item: int | None}`.
  - `class Revisao(BaseModel)`: `incluir: list[Novo]` (`fonte, s, e, tipo: G|M|F, canto, texto`), `descartar: list[int]`, `retranscrever: list[Trecho]` (`fonte, s, e, tipo, canto`), `cenario: list[{i, canto}]`, `tipo: list[{i, tipo}]`, `grupos: list[{i, grp}]`, `juntar: list[{i, anexo}]` (o anexo cola logo depois do item `i`).
  - `revisar_itens(ia, itens: list[Item], frases: list[dict], folhas: list[Path]) -> Revisao` (lança `ErroIA`).
  - `aplicar_revisao(itens: list[Item], rev: Revisao, duracoes: dict[str, float], retranscrever_fn: Callable[[str, float, float], str]) -> tuple[list[Item], list[str]]` — ignora (com aviso `"revisor: <motivo>"`) id inexistente, tempo fora de `[0, duração da fonte]`, `e - s < 0.5`, canto fora dos que existem; renumera no fim.
  - `retranscrever(wav: Path, s: float, e: float, modelo, fonte: str, pasta: Path) -> list[Palavra]` — corta o trecho, transcreve com o modelo grande e devolve as palavras com o tempo do bruto.
- Prompt do revisor (pt-BR, regras do spec): gancho/módulo que ficou de fora por pausa longa entra; duas versões da mesma fala → fica a limpa (descarta a outra); trecho com voz sem texto → `retranscrever`; cenário errado → `cenario`; tamanhos falados em dois módulos → `juntar`; "numeração maior" e afins marcados como tamanho por engano → `tipo`; módulo do mesmo assunto que o gancho → mesmo `grp`; nunca inventa trecho nem muda a ordem da fala dentro de um item. `max_tokens=max(2000, 30 × nº de frases)`.

- [ ] **Step 1: Testes** (IA falsa como nos testes do `decisoes`): `aplicar_revisao` com `incluir` válido → item novo entra e a lista é renumerada; `incluir` com `e` além da duração → ignorado + aviso; `descartar` de id inexistente → aviso; `juntar` → o anexo vira item logo depois e os dois ficam com o mesmo `grp`; `retranscrever` chama `retranscrever_fn` e o texto devolvido vira o item; `revisar_itens` com IA que lança `ErroIA` → em `normal.py` a lista segue igual e o aviso `"revisor indisponível: lista original"` vai para o log; nível `pro_max` não chama o revisor.
- [ ] **Step 2:** `uv run pytest tests/test_revisor.py` → FAIL.
- [ ] **Step 3:** Implementar; folhas = até 6 quadros por cenário (`midia.salvar_quadro` no meio de itens espaçados), no máx. 12 imagens.
- [ ] **Step 4:** `uv run pytest tests/test_revisor.py tests/test_job.py` → PASS; suíte toda verde.
- [ ] **Step 5: Commit** `feat(worker): revisor Claude do PRO entre segmentar e planejar`.

### Task 9: Worker — conferência de amostras de áudio por trecho

**Files:**
- Modify: `worker/src/staffy_worker/conferir.py`, `worker/src/staffy_worker/conferir_job.py`
- Test: `worker/tests/test_conferir.py`

**Interfaces:**
- Produces: `checar_amostras(trecho: Path, tolerancia_s: float = 0.05) -> str | None` — duração do áudio (`nb_samples / sample_rate` do ffprobe) × duração do vídeo; diferença maior que a tolerância → `"áudio fora do vídeo no trecho <nome> (<a>s × <v>s)"`. Em `conferir_videos`, roda em cada trecho antes do lag.
- Ruling (cabe ao construtor): o recorte sem reamostragem assíncrona já é o caminho do `render_trecho` (áudio do wav 48 kHz corrigido); a conferência pega o caso que escapar e barra o vídeo com o motivo (o Victor libera ou tenta de novo).

- [ ] **Step 1: Testes:** trecho gerado com 4,0 s de vídeo e 4,0 s de áudio → `None`; com áudio de 5,4 s em vídeo de 4,0 s (fixture ffmpeg `-t` diferente por stream) → mensagem com os dois números.
- [ ] **Step 2:** pytest → FAIL. **Step 3:** implementar. **Step 4:** `uv run pytest tests/test_conferir.py tests/test_job.py` → PASS.
- [ ] **Step 5: Commit** `feat(worker): confere amostras de áudio × duração de cada trecho`.

### Task 10: Worker — guardar o plano e avisar o gasto do mês

**Files:**
- Modify: `worker/src/staffy_worker/job.py` (`limpar`), `worker/src/staffy_worker/laco.py`
- Create: `worker/src/staffy_worker/gasto.py`
- Test: `worker/tests/test_job.py`, `worker/tests/test_gasto.py` (novo)

**Interfaces:**
- Produces: `limpar(pasta: Pasta, guardar_em: Path | None = None, dias: int = 30) -> None` — antes de apagar, copia `estado.json` e todo `*.json` de decisão (itens, plano, revisão, `agente/entrega/import.json`, `agente/log.jsonl`) para `guardar_em/<job_id>/` e apaga de `guardar_em` as pastas com mais de `dias`; `job.py` passa `deps.work_dir / "_planos"`. `gasto_do_mes(banco, agora: datetime) -> float` (soma `custo_ia_usd` dos jobs criados desde o dia 1 em São Paulo, via `banco.ler`); `avisar_gasto(banco, limite_usd: float, agora) -> str | None` devolve `"IA no mês: US$ X (limite US$ Y)"` só quando passou; `laco.py` imprime depois de cada job.

- [ ] **Step 1: Testes:** depois de um job, `_planos/<job>/estado.json` existe e a pasta do job sumiu; pasta em `_planos` com mtime de 31 dias é apagada; `avisar_gasto` com 60 e limite 55 → texto; com 40 → `None`.
- [ ] **Step 2–4:** FAIL → implementar → `uv run pytest tests/test_job.py tests/test_gasto.py` PASS.
- [ ] **Step 5: Commit** `feat(worker): guarda o plano de cada edição por 30 dias e avisa o gasto de IA do mês`.

### Task 11: Worker — ferramentas do agente (`staffy-worker ferramenta …`)

**Files:**
- Create: `worker/src/staffy_worker/promax/__init__.py`, `worker/src/staffy_worker/promax/ferramentas.py`
- Modify: `worker/src/staffy_worker/cli.py` (subcomando `ferramenta`)
- Test: `worker/tests/test_ferramentas.py` (novo)

**Interfaces:**
- Produces: subcomandos que só leem/escrevem dentro de `--pasta` (o diretório do agente) e imprimem JSON numa linha:
  - `transcricao --fonte F` → frases com tempos (`revisor.frases` sobre a transcrição já feita).
  - `retranscrever --fonte F --s S --e E` → `retranscrever` (Task 8).
  - `quadros --fonte F --t T1,T2,…` → jpgs em `quadros/` (caminhos).
  - `energia --fonte F --s S --e E` → rms em janelas de 50 ms (para achar sílaba cortada).
  - `trecho --fonte F --s S --e E --zoom 0|1 --nome N` → `render_trecho` (mesma saída do PRO) em `trechos/N.mp4`.
  - `montar --trechos a,b,c --saida entrega/<arquivo>.mp4` → `render.montar` (loudnorm).
  - `conferir --video entrega/<arquivo>.mp4` → `{sync, amostras, folha}` (`checar_sync`, `checar_amostras`, `folha_de_contato`).
  - `capa --video … --saida entrega/capas/<arquivo>.jpg` → `conferir.capa`.
  - Qualquer caminho resolvido fora de `--pasta` → sai com código 2 e `{"erro":"fora da pasta"}`.
- Ruling (spec deixa ao construtor): as ferramentas são os portes do worker (mesma lógica do protótipo, já corrigida), não cópias dos scripts; os scripts do protótipo vão só como referência de leitura em `promax/referencia/` (cópia, sem rodar).

- [ ] **Step 1: Testes** (bruto de teste do `conftest`): `trecho` gera mp4 1080x1920; `montar` + `conferir` devolve `sync: null`; `--saida ../fora.mp4` → código 2; `transcricao` lista frases com `s < e`.
- [ ] **Step 2–4:** FAIL → implementar → `uv run pytest tests/test_ferramentas.py` PASS.
- [ ] **Step 5: Commit** `feat(worker): ferramentas do PRO MAX sobre os portes do worker, presas à pasta do pedido`.

### Task 12: Worker — agente PRO MAX (runner, limites e cerca)

**Files:**
- Create: `worker/src/staffy_worker/promax/agente.py`, `worker/src/staffy_worker/promax/REGRAS_AGENTE.md`
- Modify: `worker/pyproject.toml` (`claude-agent-sdk`), `worker/uv.lock`
- Test: `worker/tests/test_agente.py` (novo)

**Interfaces:**
- Consumes: ferramentas (Task 11); `cfg.modelo_agente`, `teto_promax_*` (Task 5).
- Produces:
  - `permitir(comando: str, pasta: Path) -> str | None` — None = pode; senão o motivo. Permitidos: `staffy-worker ferramenta …`, `ffprobe`, `ffmpeg` (sem `-f` de rede, sem URL), `ls`, `cat`, `head`, `tail`, `wc`, `jq`, `python3 -c` sem `import os|subprocess|socket|shutil`; nenhum argumento que resolva fora de `pasta` (absoluto, `..`, `~`, link simbólico); sem `;`, `&&`, `|` para comando fora da lista, sem `>` fora da pasta.
  - Hook `PreToolUse` (Bash/Read/Write/Edit/Glob/Grep) que nega com o motivo de `permitir` ou de caminho fora da pasta; `allowed_tools=["Bash","Read","Write","Edit","Glob","Grep"]`, `cwd=pasta`, `max_turns=cfg.teto_promax_turnos`, `max_budget_usd=cfg.teto_promax_usd`, `model=cfg.modelo_agente`, `env={"ANTHROPIC_API_KEY": …}` só com a chave do worker, sem MCP, sem web.
  - `rodar_agente(pasta: Path, contexto: dict, cfg, ao_status: Callable[[int, int], None]) -> ResultadoAgente` — `ResultadoAgente(custo_usd: float, parou: str | None, entregues: int)`; `parou` ∈ `None | "custo" | "turnos" | "tempo" | "erro: <msg>"`; tempo via `asyncio.wait_for(…, cfg.teto_promax_min × 60)`; lê `status.json` (`{"feitos": n, "total": m}`) depois de cada ferramenta e chama `ao_status`; tudo que o agente disser vai para `log.jsonl`.
  - Prompt = `REGRAS_AGENTE.md` + contexto da sessão (modo, corpo, nvid, cenários, roteiro, produto, aprendizados: últimas edições e reprovações) + "continue do que já está em `entrega/` e `status.json`" quando a pasta já tem entrega.
  - `REGRAS_AGENTE.md`: só as regras de edição do `PROCESSAMENTO.md` (SEM_CURTO, ganchos visuais com pausa, retranscrever buraco, descartar gaguejada, sílaba cortada pelo rms, cenário por tempo, `tam`/`anexo`, `grp`, trocar módulo que repete o gancho, um vídeo por pedido do plano, CTA curto). Onde o original manda perguntar: segue a configuração da sessão e anota em `log.jsonl`. **O Victor aprova este arquivo antes da execução da Task 13.**
- [ ] **Step 1: Testes** (sem chamar a API: o `query` do SDK é injetado): `permitir("staffy-worker ferramenta trecho --fonte b1 …", p) is None`; `permitir("cat /etc/passwd", p)`, `permitir("ls ../", p)`, `permitir("curl x", p)`, `permitir("ffmpeg -i https://x …", p)`, link simbólico para fora → motivo; `rodar_agente` com `query` falso que devolve `ResultMessage(subtype="error_max_budget_usd", total_cost_usd=5.01)` → `parou="custo"`, `custo_usd=5.01`; com `asyncio` que passa do tempo → `parou="tempo"`; `status.json` `{"feitos":3,"total":30}` → `ao_status(3,30)`.
- [ ] **Step 2–4:** FAIL → implementar → `uv run pytest tests/test_agente.py` PASS; `uv sync` traz o SDK e `uv run python -c "import claude_agent_sdk"` funciona no Mac (o construtor confirma que o SDK roda sem Node instalado; se precisar, documenta em `docs/onboarding.md`).
- [ ] **Step 5: Commit** `feat(worker): agente PRO MAX com cerca na pasta do pedido, tetos de custo, tempo e turnos`.

### Task 13: Worker — PRO MAX no pedido (entrega → conferir → publicar)

**Files:**
- Create: `worker/src/staffy_worker/promax/fluxo.py`
- Modify: `worker/src/staffy_worker/job.py`
- Test: `worker/tests/test_promax.py` (novo)

**Interfaces:**
- Consumes: `rodar_agente` (Task 12), `checar_amostras` (Task 9), `escrever_textos`, `publicar`, `decidir_saida`.
- Produces: `pasta_do_agente(work_dir: Path, job_id: str) -> Path` = `work_dir/_agente/<job_id>/` (fora das pastas de rodada, sobrevive ao "Tentar de novo"); `ler_entrega(pasta: Path) -> tuple[list[dict], list[dict]]` (vídeos válidos; barrados `{n, motivo}` — JSON malformado = todos barrados com `"entrega ilegível"`); `conferir_entrega(videos: list[dict], dc: Path, deps) -> list[dict]` (sync, amostras, 1080x1920, 10–120 s, revisão da folha; mesmo formato de `conferir_videos`); `fluxo_promax(job, sessao, cfg_sessao, brutos, palavras, origens, deps, prog) -> tuple[str, list[dict], dict]` (status, vídeos para `publicar`, resumo com `custo_ia_usd` = IA do worker + agente e `motivo`).
- Regras: entrega sem `headline/legenda/hashtags` → `escrever_textos`; `nvid` = da sessão; `parou` não nulo → status `precisa_ajuda` com motivo `"PRO MAX parou (<parou>) com <k> de <nvid> vídeos"` e publica só os que passaram; `parou` nulo → `decidir_saida` normal. Em `job.py`: depois de `transcrever`, `nivel_do_job(job) == "pro_max"` e `tipo == "normal"` → `fluxo_promax`; único/avulso seguem o caminho de hoje mesmo em PRO MAX (Ruling: o agente cobre o normal primeiro).

- [ ] **Step 1: Testes** (agente falso que escreve uma entrega na pasta): entrega com 3 vídeos válidos → publica 3 `pendente` com textos; um vídeo 720x1280 → barrado `"fora de 1080x1920"`; `import.json` quebrado → `precisa_ajuda`, 0 publicados; agente `parou="custo"` com 2 entregues bons → `precisa_ajuda` com os 2 e o motivo com "custo"; rodar de novo o mesmo job (rodada 2) reaproveita `_agente/<job>/entrega`; `custo_ia_usd` do resumo soma o agente.
- [ ] **Step 2–4:** FAIL → implementar → `uv run pytest -q` (suíte toda) PASS; ruff limpo; `test_file_size` verde.
- [ ] **Step 5: Commit** `feat(worker): PRO MAX ponta a ponta — o agente entrega, o worker confere e publica`.

### Task 14: Referência, documentação e teste no Mac

**Files:**
- Modify: `worker/src/staffy_worker/referencia.py` (opção `--nivel pro|pro_max`), `docs/architecture.md` (seção 08c), `docs/onboarding.md` (envs novas), `docs/superpowers/specs/2026-12-04-08c-edicao-pro-promax-design.md` (casos da blusa em "PRO revisor")

- [ ] **Step 1:** Teste: `referencia` com `--nivel pro_max` e agente falso gera o relatório com custo e tempo da etapa `agente`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** Comando para o Victor rodar no Mac (fora do VM, é longo): `staffy-worker referencia <bruto da regata> --nivel pro` e `--nivel pro_max`, comparando com `creatoros/videos-edited/2026-12-03/regata-poliamida-alivenn`. Resultado anotado no ledger.
- [ ] **Step 6: Commit** `docs: 08c na arquitetura e no onboarding; referência por nível`.
