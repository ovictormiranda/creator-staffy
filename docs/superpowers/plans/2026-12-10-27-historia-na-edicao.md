# 27 — História na edição Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** os vídeos montados pelo worker contam uma história (gancho promete, corpo entrega em ordem, CTA fecha) sem nunca diminuir a quantidade.

**Architecture:** etapa nova "historia" (1 chamada de IA marca papel/assunto/promessa dos itens), planejador usa as marcas (prioriza o que cumpre a promessa, evita assunto repetido, ordena o corpo), etapa "revisar_plano" (1 chamada propõe trocas que o código valida). O vídeo leva `historia_ok`/`falta`; quando falso, o texto vai em `textos.historia` e o app mostra na revisão. PRO MAX recebe as regras em texto.

**Tech Stack:** Python 3.12 (worker, pydantic, pytest), Next.js/React (app, vitest).

**Spec:** `docs/superpowers/specs/2026-12-10-27-historia-na-edicao-design.md`

## Global Constraints
- Nunca reduzir a quantidade de vídeos; vídeo sem história sai com aviso.
- Sem marcas (IA falhou / sem conferência) o plano é idêntico ao de hoje (testes atuais do planejar passam sem mudança).
- Reprocessar dá o mesmo plano: as duas respostas de IA ficam cacheadas por `_etapa`.
- No máximo 2 chamadas de IA por edição, só texto, com `deps.ia_revisor or deps.ia`.
- Papéis: `abre | mostra | detalhe | prova | preco | fecha`; ordem do corpo: mostra → detalhe → prova → preco → sem papel.
- O revisor só troca módulos de corpo (M que não é tamanho), mesmo cenário, sem `anexo`, sem ferir `grp`.
- Sem migração de banco (`textos` é jsonb e a edição de campo usa `jsonb_set`, que preserva `historia`).
- Testes do worker no VM: `cd worker && PYTHONPATH=src $HOME/vw/bin/python -m pytest <arquivos> -q -p no:cacheprovider` (venv leve com pytest+pydantic; a suíte completa roda no Mac com `uv run pytest`).

## Review Focus
1. Itens de take (gravados pelo app) e falados misturados: `i` renumerados — marcas por `i` têm de valer para os dois.
2. Resposta da IA com `i` repetido, `pede` apontando para gancho/CTA/tamanho, ou papel inventado → ignorado sem derrubar.
3. Cache antigo de "planejar" (jobs reprocessados de antes do 27) sem `historia_ok`/`falta` no JSON → `de_json` aceita.
4. Modo "aleatorio" com 2 cenários: ordenar por papel não pode juntar dois cortes seguidos no mesmo cenário.
5. Revisor propõe trocar módulo que é dono de `anexo` ou que é o próprio anexo → recusado.

---

### Task 1: Marcas da história (`historia.py`)

**Files:**
- Create: `worker/src/staffy_worker/historia.py`
- Test: `worker/tests/test_historia.py`

**Interfaces:**
- Produces:
  - `PAPEIS: tuple[str, ...] = ("abre","mostra","detalhe","prova","preco","fecha")`; `ORDEM_CORPO = {"mostra":0,"detalhe":1,"prova":2,"preco":3}` (sem papel = 4).
  - `class Marca(BaseModel)`: `i: int`, `papel: str | None = None`, `assunto: str = ""`, `promete: str = ""`, `pede: list[int] = []`.
  - `class Marcas(BaseModel)`: `itens: list[Marca] = []`.
  - `dicas_do_roteiro(roteiro: dict | None) -> list[dict]` → `[{"kind":"G"|"M"|"F","texto":str,"papel":str|None,"exige":str|None}]` lendo `ganchos[k].hist[i]`, `modulos[k]` só dos índices em `mod_sel`, `ctas[k].hist[i]`; entrada ruim → `[]`.
  - `marcar_itens(ia, itens: list[Item], dicas: list[dict]) -> dict[int, Marca]` (uma chamada `ia.json(prompt, Marcas, max_tokens=6000)`; valida: `i` inexistente sai, primeiro `i` repetido vale, papel fora de `PAPEIS` vira None, `promete`/`pede` só em gancho, `pede` só com `i` de M que não casa `planejar.TAM`; textos cortados em 60 chars).
  - `historia_do_video(seq: list[int], marcas: dict[int, Marca]) -> tuple[bool, str | None]`: gancho sem marca ou sem `promete` → `(True, None)`; algum `pede` no vídeo → `(True, None)`; senão `(False, "o gancho promete <promete> e nenhum módulo do vídeo mostra isso")`.
  - `marcas_para_json(m: dict[int, Marca]) -> list[dict]`, `marcas_de_json(xs: list[dict]) -> dict[int, Marca]`.

- [ ] **Step 1: Write the failing tests** em `tests/test_historia.py`:
  - `test_dicas_do_roteiro_le_versao_atual_e_so_modulos_escolhidos`: roteiro `{"ganchos":[{"hist":[{"texto":"velho"},{"texto":"novo","papel":"abre","exige":"teste"}],"i":1}],"modulos":[{"texto":"M0"},{"texto":"M1","papel":"prova"}],"mod_sel":[1],"ctas":[{"hist":[{"texto":"C"}],"i":0}]}` → `[{"kind":"G","texto":"novo","papel":"abre","exige":"teste"},{"kind":"M","texto":"M1","papel":"prova","exige":None},{"kind":"F","texto":"C","papel":None,"exige":None}]`; `dicas_do_roteiro(None) == []`; `dicas_do_roteiro({"ganchos":"x"}) == []`.
  - `test_marcar_itens_valida_a_resposta`: itens G0 "Teste do amassado", M1 "Amassa e solta", M2 "Eu visto 36" (tamanho), F3 "Carrinho"; IA falsa devolve `{"itens":[{"i":0,"papel":"abre","promete":"teste do amassado","pede":[1,2,3,9]},{"i":1,"papel":"prova","promete":"x","pede":[0]},{"i":1,"papel":"mostra"},{"i":7,"papel":"abre"},{"i":3,"papel":"vilao"}]}` → `m[0].pede == [1]`; `m[1].papel == "prova"` e `m[1].promete == ""` e `m[1].pede == []`; `7 not in m`; `m[3].papel is None`.
  - `test_marcar_itens_prompt_leva_falas_e_dicas`: o prompt recebido contém `"G0: Teste do amassado"` e o texto da dica, e `max_tokens == 6000`.
  - `test_historia_do_video`: com `m={0: Marca(i=0, promete="teste do amassado", pede=[1])}`: `historia_do_video([0,1,3], m) == (True, None)`; `historia_do_video([0,2,3], m) == (False, "o gancho promete teste do amassado e nenhum módulo do vídeo mostra isso")`; sem marca do gancho → `(True, None)`.
  - `test_marcas_json_ida_e_volta`.
- [ ] **Step 2:** rodar `tests/test_historia.py` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar `historia.py` (importa `Item` e `TAM` de `planejar`; o prompt lista `G{i}/M{i}/F{i}: texto (dur s)` e as dicas, pede JSON compacto com frases curtas).
- [ ] **Step 4:** rodar → PASS.
- [ ] **Step 5:** commit `feat(worker): marcas da história dos itens (27)`.

### Task 2: Planejador com marcas

**Files:**
- Modify: `worker/src/staffy_worker/planejar.py`
- Test: `worker/tests/test_planejar.py`

**Interfaces:**
- Consumes: `Marca`, `ORDEM_CORPO`, `historia_do_video` (Task 1). Ruling: `historia.py` importa `TAM` de `planejar` e `planejar` importa de `historia` → mover `TAM` para `itens.py` e reexportar em `planejar` (`from staffy_worker.itens import TAM`) para não criar ciclo.
- Produces:
  - `Video` ganha `historia_ok: bool = True` e `falta: str | None = None` (defaults: cache antigo carrega).
  - `planejar(itens, modo, minimo, maximo, semente, marcas: dict[int, Marca] | None = None) -> list[Video]`.
  - `ordenar_corpo(corpo: list[Item], marcas: dict[int, Marca], antes: Item, modo: str) -> list[Item]` — ordena por `ORDEM_CORPO` (estável), anexo colado no dono; se `modo == "aleatorio"` e a nova ordem (com `antes` na frente) tiver mais pares seguidos no mesmo cenário que a original, devolve a original.
  - `video_de(n: int, modo: str, seq: list[Item], marcas: dict[int, Marca]) -> Video` — zoom/cantos/dur como hoje + `historia_do_video`.
- [ ] **Step 1: Write the failing tests** (os 9 atuais ficam iguais):
  - `test_sem_marcas_plano_igual_ao_de_hoje`: `planejar(I, m, 1, 2, "s") == planejar(I, m, 1, 2, "s", marcas={})` para os 3 modos.
  - `test_gancho_puxa_o_modulo_que_cumpre_a_promessa`: com `marcas={0: Marca(i=0, promete="fenda", pede=[3])}` (M "A fenda valoriza") todos os vídeos do gancho 0 têm 3 no seq e `historia_ok`.
  - `test_corpo_em_ordem_de_historia`: marcas `{2:"preco",3:"mostra",4:"prova"}` em modo "mesmo", corpo 3–4: no seq, os M do corpo (antes do tamanho e do CTA) aparecem em ordem mostra < prova < preco.
  - `test_aleatorio_nao_junta_cenario_por_causa_da_ordem`: itens "AB", modo "aleatorio", marcas que inverteriam a alternância → nenhum par seguido com o mesmo `canto` no corpo a mais do que sem marcas.
  - `test_evita_assunto_repetido`: dois M com `assunto="tecido"` não entram no mesmo vídeo quando há outro M livre.
  - `test_promessa_sem_modulo_vira_aviso`: gancho com `promete="cores"` e `pede=[]` → `historia_ok is False` e `falta` contém "cores"; quantidade de vídeos igual à de sem marcas.
  - `test_cache_antigo_sem_campos_novos`: `de_json([{n,modo,seq,zoom,cantos,dur}])[0].historia_ok is True`.
- [ ] **Step 2:** rodar `tests/test_planejar.py` → os novos FAIL.
- [ ] **Step 3:** implementar. Chave do `pick` passa a ser `(x.i not in pede, assunto repetido no vídeo, use[x.i], <chaves de hoje>)` só quando há marcas (sem marcas, `pede` vazio e assunto "" → mesma ordem de hoje). O corpo é ordenado com `ordenar_corpo` antes de somar tamanho/CTA; `Video` construído por `video_de`.
- [ ] **Step 4:** rodar `tests/test_planejar.py tests/test_historia.py` → PASS.
- [ ] **Step 5:** commit `feat(worker): planejador usa a história (27)`.

### Task 3: Revisor do plano

**Files:**
- Create: `worker/src/staffy_worker/revisar_plano.py`
- Test: `worker/tests/test_revisar_plano.py`

**Interfaces:**
- Consumes: `Video`, `video_de`, `ordenar_corpo` (Task 2); `Marca` (Task 1).
- Produces:
  - `class Troca(BaseModel)`: `n: int`, `sai: int`, `entra: int`, `porque: str = ""`; `class AvisoHistoria(BaseModel)`: `n: int`, `frase: str`; `class RevisaoPlano(BaseModel)`: `trocas: list[Troca] = []`, `avisos: list[AvisoHistoria] = []`.
  - `pedir_revisao(ia, plano: list[Video], itens: list[Item], marcas: dict[int, Marca]) -> RevisaoPlano` (uma chamada, `max_tokens=4000`).
  - `aplicar_revisao_plano(plano, itens, marcas, rev: RevisaoPlano) -> tuple[list[Video], list[str]]` — avisos de log para cada troca recusada.
- [ ] **Step 1: Write the failing tests:**
  - `test_troca_valida_entra_reordena_e_recalcula`: troca M por outro M do mesmo cenário → novo seq com `entra`, corpo reordenado, `dur`, `cantos`, `zoom` recalculados, `historia_ok` recalculado (vira True se `entra` está no `pede`).
  - `test_trocas_invalidas_sao_recusadas`: cada uma recusada com aviso e vídeo intacto — `entra` inexistente; `sai` fora do vídeo; tipo diferente (G/F); módulo de tamanho; `entra` já no vídeo; cenário diferente; `sai` com anexo ou `entra` que é anexo; `grp` igual a outro do vídeo; `entra` cujo uso passaria do maior uso atual + 1; segunda troca no mesmo `n`.
  - `test_aviso_so_derruba`: aviso `{n, frase}` em vídeo `historia_ok=True` → False com `falta=frase[:160]`; nunca levanta um False.
  - `test_quantidade_nunca_muda`: `len(saida) == len(plano)` e mesmos `n`.
- [ ] **Step 2:** rodar → FAIL.
- [ ] **Step 3:** implementar (o prompt mostra cada vídeo como `n: G0 abre | M3 mostra | M5 prova | F9` com textos curtos, regras e o limite de uma troca por vídeo).
- [ ] **Step 4:** rodar → PASS.
- [ ] **Step 5:** commit `feat(worker): revisor do plano da história (27)`.

### Task 4: Ligar no fluxo normal e no publicar

**Files:**
- Modify: `worker/src/staffy_worker/normal.py:120-135` (entre o revisor PRO e "planejar"), `worker/src/staffy_worker/job.py` (montagem de `videos`, ~linha 227)
- Test: `worker/tests/test_historia.py` (função pura nova) — a integração com `_etapa` roda na suíte do Mac (`tests/test_job.py`).

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `etapa_historia(ia, lista, roteiro) -> dict` em `historia.py` → `{"marcas": list[dict], "aviso": str | None}`, nunca lança (qualquer exceção → `{"marcas": [], "aviso": "história: marcas indisponíveis (<tipo do erro>)"}`); `textos_com_historia(textos: dict, v: Video) -> dict` em `historia.py` → adiciona `"historia": v.falta` quando `not v.historia_ok`.
- [ ] **Step 1: Write the failing tests:** `test_etapa_historia_nao_derruba` (IA que lança → marcas vazias e aviso); `test_textos_com_historia` (ok → igual; falso → com `historia`).
- [ ] **Step 2:** rodar → FAIL.
- [ ] **Step 3:** implementar as duas funções; em `normal.py`: `r_h = _etapa(deps, job, pasta, "historia", lambda: etapa_historia(deps.ia_revisor or deps.ia, lista, sessao.get("roteiro")), lambda r: {"marcas": len(r["marcas"]), "aviso": r["aviso"]})`; aviso entra em `avisos`; `planejar(..., marcas=marcas_de_json(r_h["marcas"]))`; depois `_etapa("revisar_plano", ...)` que chama `pedir_revisao` + `aplicar_revisao_plano` com try/except (falha → plano das regras + aviso) e guarda `{"plano": plano_para_json(...), "avisos": [...]}`. Em `job.py`, `"textos": textos_com_historia(txt.get(...), por_n[x["n"]])`.
- [ ] **Step 4:** rodar `tests/test_historia.py tests/test_planejar.py tests/test_revisar_plano.py` → PASS; `python -m py_compile src/staffy_worker/normal.py src/staffy_worker/job.py`.
- [ ] **Step 5:** commit `feat(worker): história no fluxo normal e aviso por vídeo (27)`.

### Task 5: PRO MAX e app

**Files:**
- Modify: `worker/src/staffy_worker/promax/REGRAS_AGENTE.md` (seção nova "História do vídeo")
- Modify: `app/src/lib/revisao/consultas.ts` (`historia: string | null` em `VideoDaSessao`, de `textos.historia` se string, cortado em 200)
- Modify: `app/src/app/app/sessao/_componentes/revisao/Revisao.tsx` (linha antes do "Reprovado")
- Test: `worker/tests/test_promax.py` (seção presente), `app/src/app/app/sessao/_componentes/revisao/revisao.test.tsx`, `app/src/lib/revisao/*.test.ts` se existir o de consultas
- [ ] **Step 1: Write the failing tests:**
  - worker: `test_regras_tem_historia`: o texto de `REGRAS_AGENTE.md` contém "## História do vídeo", "mostra → detalhe → prova → preço" e "nunca deixe de entregar".
  - app: vídeo com `historia: "o gancho promete cores e nenhum módulo do vídeo mostra isso"` mostra o texto `História: o gancho promete cores…`; sem `historia`, nada.
- [ ] **Step 2:** rodar → FAIL.
- [ ] **Step 3:** implementar. Copy do app: `<p className="rev-historia caption">História: {v.historia}</p>`; css: cor `--muted`.
- [ ] **Step 4:** rodar os testes do worker e `npx vitest run src/app/app/sessao/_componentes/revisao src/lib/revisao`, `tsc`, `eslint` → PASS.
- [ ] **Step 5:** commit `feat: história no PRO MAX e aviso na revisão (27)`.
