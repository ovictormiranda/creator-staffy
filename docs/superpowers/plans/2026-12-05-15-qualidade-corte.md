# 15 — Qualidade do corte (PRO e PRO MAX) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um módulo de corte único (`cortes.py`) que os dois níveis usam: folga de 2 s no gancho, vazios do meio
removidos (1 s antes de cada volta no gancho), fim depois da voz, conferência das bordas por retranscrição; mais o
motivo do "revisor indisponível".

**Architecture:** `cortes.cortar()` é puro (palavras + energia → `Item` com `partes`); `cortes.conferir_bordas()`
recebe uma função de retranscrição (Whisper local) e alarga/apara. `render_trecho` passa a renderizar `partes`
emendadas num trecho só (montar não muda). PRO: `normal.py` troca `apertar` por cortes. PRO MAX: a ferramenta
`trecho` ganha `tipo` e `exato` e usa o mesmo módulo. Único/avulso continuam no `apertar`.

**Tech Stack:** Python 3.12, uv, numpy, faster-whisper, ffmpeg (Mac 9.1 / VM 4.4), pytest, ruff 120.

**Spec:** `docs/superpowers/specs/2026-12-05-15-qualidade-corte-design.md`

## Global Constraints

- Constantes nomeadas em `cortes.py` (spec, ajustáveis depois de 06/12): `FOLGA_GANCHO = 2.0`, `FOLGA_VOLTA = 1.0`,
  `VAZIO = 0.6`, `RESPIRO = 0.15`, `FOLGA_FIM = 0.08`, `ALARGA_MAX = 0.3`, `ALARGA_PASSO = 0.04`,
  `MARGEM_CHAVE = 0.05`, `BORDA_INI = 1.0`, `BORDA_FIM = 1.5`, `MIN_PARTE = 0.25`.
- Gancho nunca começa antes do fim da palavra anterior na mesma fonte + `MARGEM_CHAVE` (é a palavra "gancho"
  ou a fala anterior); sem palavra anterior, nunca antes de 0.
- Sem custo de API novo: a retranscrição é o Whisper local já carregado.
- Planos salvos sem `partes` continuam lendo e renderizando como antes (`partes=None` = um corte só).
- Vídeo da Vanessa nunca vai para o git; testes com bruto real são `@pytest.mark.referencia` e pulam sem o arquivo.
- Testes: `cd worker && uv run pytest -q -m "not referencia"` (na VM: `UV_PROJECT_ENVIRONMENT=$HOME/.venv-worker`);
  ruff check + format limpos. Render testado também com `STAFFY_FFMPEG_EXTRA` (ffmpeg 9).

## Review Focus

1. Folga do gancho invadindo a fala anterior quando não há "gancho" falado (take com fala antes, revisor que incluiu
   item): deve parar no fim da palavra anterior + 0,05 s → `test_gancho_para_na_fala_anterior` (Task 1).
2. Pedaço minúsculo depois de cortar vazios (uma palavra solta, ruído): pedaço < `MIN_PARTE` se junta ao vizinho,
   nunca vira trecho de 0,1 s → `test_pedaco_curto_junta_com_o_vizinho` (Task 1).
3. Whisper que não ouve nada na borda (silêncio, música): não alarga em loop nem apara tudo; mantém e avisa →
   `test_retranscricao_vazia_mantem_e_avisa` (Task 2).
4. `estado.json` de job antigo (sem `partes`) e plano novo com `partes` em lista JSON: os dois voltam iguais →
   `test_partes_ida_e_volta_no_json` (Task 1).
5. Agente pedindo trecho com `s`/`e` que cortam no meio de uma palavra ou fora das palavras: o módulo usa as palavras
   dentro de [s−0,05, e+0,2]; sem nenhuma, devolve o corte pedido com aviso → `test_trecho_sem_palavras_corta_o_pedido`
   (Task 5).

---

### Task 1: `cortes.cortar` — regras de corte e `Item.partes`

**Files:**
- Create: `worker/src/staffy_worker/cortes.py`
- Modify: `worker/src/staffy_worker/itens.py` (campo `partes`, `de_json` converte listas em tuplas)
- Test: `worker/tests/test_cortes.py`

**Interfaces:**
- Produces:
  - `Item.partes: tuple[tuple[float, float], ...] | None = None` (sempre ≥ 2 pedaços quando não-`None`; `s`/`e` do
    item = começo do 1º / fim do último).
  - `cortar(item: Item, palavras: list[Palavra], db: np.ndarray) -> tuple[Item, list[str]]` — `palavras` = todas
    da fonte (ordem de tempo); `db` = `midia.energia_db` (10 ms) do wav da fonte.
  - `cortar_todos(itens: list[Item], palavras: dict[str, list[Palavra]], energia: dict[str, np.ndarray]) -> tuple[list[Item], list[str]]`
    (itens tipo `C` passam intocados).
  - `palavras_do_item(item: Item, palavras: list[Palavra]) -> list[Palavra]` — mesma fonte, `s >= item.s - 0.05` e
    `e <= item.e + 0.2`.

Regras (spec, metas 2): falas = palavras do item divididas onde `w[k+1].s - w[k].e > VAZIO`. Começo de voz /
fim de voz por energia (limiar relativo como `apertar._corridas`: percentil 70 − 20 dB na janela da fala), sem a
regra de "pular som curto inicial". Pedaço:
- G, 1º pedaço: `max(limite, 1ª_palavra.s - FOLGA_GANCHO)`; demais pedaços do G: `max(fim_do_pedaço_anterior, palavra.s - FOLGA_VOLTA)`.
- M/F, 1º pedaço: início de voz − 0,03 (≥ `limite`); demais: início de voz − (`RESPIRO` − `FOLGA_FIM`).
- Fim de todo pedaço: `fim_voz + FOLGA_FIM`, onde `fim_voz` = último quadro acima do limiar em
  [última.s, última.e + 0,3]; nunca antes de `última.e`.
- Pedaço com duração < `MIN_PARTE` junta com o vizinho mais próximo (sem cortar o vazio entre eles).
- Item sem palavras: devolve o item igual + aviso `f"item {i}: sem palavras, corte mantido"`.

- [ ] **Step 1: Write the failing tests** (`test_cortes.py`; helpers `pal(w, s, e, fonte="b")` e
  `db_com_voz(trechos: list[tuple[float,float]], dur: float)` → array −60 dB com −15 dB nos trechos)

```python
def test_gancho_comeca_2s_antes_da_primeira_palavra():
    ws = [pal("Gancho.", 0.5, 1.0), pal("Olha", 4.0, 4.3), pal("isso.", 4.35, 4.8)]
    x, _ = cortar(Item(0, "G", "A", "b", 4.0, 4.8, "Olha isso."), ws, db_com_voz([(0.5, 1.0), (4.0, 4.8)], 6))
    assert x.s == pytest.approx(2.0, abs=0.01) and x.partes is None

def test_gancho_nao_volta_antes_da_palavra_gancho():
    ws = [pal("Gancho.", 0.5, 1.0), pal("Olha", 1.8, 2.1)]
    x, _ = cortar(Item(0, "G", "A", "b", 1.8, 2.1, "Olha"), ws, db_com_voz([(0.5, 1.0), (1.8, 2.1)], 4))
    assert x.s == pytest.approx(1.05, abs=0.01)

def test_gancho_para_na_fala_anterior():  # sem "gancho": a palavra anterior é fala
    ws = [pal("barato.", 9.0, 9.5), pal("Olha", 10.0, 10.3)]
    x, _ = cortar(Item(0, "G", "A", "b", 10.0, 10.3, "Olha"), ws, db_com_voz([(9.0, 9.5), (10.0, 10.3)], 12))
    assert x.s == pytest.approx(9.55, abs=0.01)

def test_gancho_de_take_comeca_no_zero():
    ws = [pal("Olha", 1.2, 1.5)]
    x, _ = cortar(Item(0, "G", "A", "b", 1.1, 1.6, "Olha"), ws, db_com_voz([(1.2, 1.5)], 3))
    assert x.s == 0.0

def test_gancho_das_cores_tira_o_vazio_e_guarda_1s_antes():
    ws = [pal("Amarelo.", 1.0, 1.5), pal("Vermelho.", 20.0, 20.6), pal("Preto.", 40.0, 40.4)]
    voz = [(1.0, 1.5), (20.0, 20.6), (40.0, 40.4)]
    x, _ = cortar(Item(0, "G", "A", "b", 1.0, 40.4, "Amarelo. Vermelho. Preto."), ws, db_com_voz(voz, 42))
    assert len(x.partes) == 3
    assert x.partes[1][0] == pytest.approx(19.0, abs=0.01) and x.partes[2][0] == pytest.approx(39.0, abs=0.01)
    assert x.partes[0][1] == pytest.approx(1.58, abs=0.02)

def test_modulo_tira_pausa_longa_com_respiro():
    ws = [pal("aproveitei", 1.0, 1.6), pal("Garantindo", 3.4, 4.0)]
    x, _ = cortar(Item(0, "M", "A", "b", 0.9, 4.1, "aproveitei Garantindo"), ws, db_com_voz([(1.0, 1.6), (3.4, 4.0)], 5))
    assert len(x.partes) == 2
    assert x.partes[0][1] == pytest.approx(1.68, abs=0.02) and x.partes[1][0] == pytest.approx(3.33, abs=0.02)

def test_pausa_curta_nao_corta():
    ws = [pal("um", 1.0, 1.4), pal("dois", 1.9, 2.3)]
    x, _ = cortar(Item(0, "M", "A", "b", 0.9, 2.4, "um dois"), ws, db_com_voz([(1.0, 1.4), (1.9, 2.3)], 3))
    assert x.partes is None

def test_fim_depois_da_voz_mesmo_com_rabo_fraco():  # "TikTok": Whisper fecha em 5.0, voz vai até 5.12
    ws = [pal("TikTok", 4.5, 5.0)]
    x, _ = cortar(Item(0, "F", "A", "b", 4.4, 5.0, "TikTok"), ws, db_com_voz([(4.5, 5.12)], 6))
    assert x.e == pytest.approx(5.20, abs=0.02)

def test_pedaco_curto_junta_com_o_vizinho():
    ws = [pal("a", 1.0, 1.1), pal("fala", 2.0, 2.6), pal("toda", 2.65, 3.0)]
    x, _ = cortar(Item(0, "M", "A", "b", 0.9, 3.1, "a fala toda"), ws, db_com_voz([(1.0, 1.1), (2.0, 3.0)], 4))
    assert x.partes is None and x.s < 1.0

def test_sem_palavras_mantem_e_avisa():
    x, av = cortar(Item(3, "M", "A", "b", 1.0, 2.0, "x"), [], db_com_voz([], 3))
    assert (x.s, x.e, x.partes) == (1.0, 2.0, None) and av == ["item 3: sem palavras, corte mantido"]

def test_partes_ida_e_volta_no_json():
    velho = {k: v for k, v in asdict(Item(0, "M", "A", "b", 1.0, 2.0, "x")).items() if k != "partes"}
    assert de_json([velho])[0].partes is None
    novo = Item(0, "M", "A", "b", 1.0, 4.0, "x", partes=((1.0, 2.0), (3.0, 4.0)))
    assert de_json(json.loads(json.dumps(para_json([novo]))))[0] == novo
```

- [ ] **Step 2: Run to verify it fails** — `uv run pytest -q tests/test_cortes.py` → FAIL (`ModuleNotFoundError: staffy_worker.cortes`).
- [ ] **Step 3: Implement** `itens.Item.partes` + `de_json` (lista → tupla de tuplas) e `cortes.py` com as
  constantes globais e as funções da Interfaces.
- [ ] **Step 4: Run** — `uv run pytest -q tests/test_cortes.py tests/test_apertar.py tests/test_planejar.py` → PASS.
- [ ] **Step 5: Commit** — `feat(worker): cortes — folga do gancho, vazios do meio e fim depois da voz`

### Task 2: `cortes.conferir_bordas` — retranscrição das bordas

**Files:** Modify `worker/src/staffy_worker/cortes.py`; Test `worker/tests/test_cortes.py`

**Interfaces:**
- Consumes: `Item.partes`, `segmentar.VARIANTES`, `segmentar.norm`.
- Produces: `conferir_bordas(item: Item, ouvir: Callable[[float, float], list[Palavra]]) -> tuple[Item, list[str]]`
  — `ouvir(s, e)` = retranscrição do áudio da fonte entre s e e.

Regras: ouve `[último_fim − BORDA_FIM, último_fim]`; se a última palavra esperada (do `item.texto`, `norm`) não é a
última ouvida nem o fim das duas últimas coladas (`"tik"+"to"` ≠ `"tiktok"`), alarga o fim em `ALARGA_PASSO` até
`ALARGA_MAX` e ouve de novo. Ouve `[1º_início, 1º_início + BORDA_INI]`; se a 1ª palavra ouvida é palavra-chave
(`VARIANTES`), o início vai para o fim dela + `MARGEM_CHAVE`; se a última ouvida no fim é palavra-chave, o fim vai
para o início dela − 0,02 e a palavra ouvida antes dela conta para a checagem da última palavra (sem nova
escuta). Nada ouvido: mantém, sem alargar. Avisos: `f"item {i}: fim alargado {d:.2f}s"`,
`f"item {i}: última palavra não confirmada"`, `f"item {i}: palavra-chave aparada"`.

- [ ] **Step 1: Write the failing tests** (`ouvir` falso que devolve palavras conforme o intervalo)

```python
def test_alarga_fim_ate_ouvir_a_ultima_palavra():
    x = Item(0, "F", "A", "b", 1.0, 5.0, "aqui no TikTok")
    ouvir = lambda s, e: [pal("no", e - 0.8, e - 0.6), pal("TikTok." if e >= 5.08 else "tik", e - 0.5, e - 0.1)] + ([] if e >= 5.08 else [pal("to", e - 0.1, e)])
    y, av = conferir_bordas(x, ouvir)
    assert y.e == pytest.approx(5.08, abs=0.001) and av == ["item 0: fim alargado 0.08s"]

def test_alarga_no_maximo_0_3s_e_avisa():
    y, av = conferir_bordas(Item(0, "F", "A", "b", 1.0, 5.0, "TikTok"), lambda s, e: [pal("tik", e - 0.4, e)])
    assert y.e == pytest.approx(5.3, abs=0.001) and "item 0: última palavra não confirmada" in av

def test_apara_modulo_no_comeco():
    ouvir = lambda s, e: [pal("Módulo.", s, s + 0.5), pal("É", s + 0.9, s + 1.0)] if s < 3 else [pal("dia", e - 0.3, e)]
    y, av = conferir_bordas(Item(0, "M", "A", "b", 2.0, 6.0, "É um dia"), ouvir)
    assert y.s == pytest.approx(2.55, abs=0.001) and "item 0: palavra-chave aparada" in av

def test_apara_palavra_chave_no_fim():
    ouvir = lambda s, e: [pal("laranja.", e - 1.2, e - 0.8), pal("Final", e - 0.5, e - 0.1)] if e - s > 1.2 else [pal("Esse", s + 0.1, s + 0.3)]
    y, _ = conferir_bordas(Item(0, "F", "A", "b", 1.0, 6.0, "Esse carrinho laranja."), ouvir)
    assert y.e == pytest.approx(5.48, abs=0.001)

def test_retranscricao_vazia_mantem_e_avisa():
    x = Item(0, "M", "A", "b", 1.0, 3.0, "um dois")
    y, av = conferir_bordas(x, lambda s, e: [])
    assert (y.s, y.e) == (1.0, 3.0) and av == ["item 0: última palavra não confirmada"]

def test_alarga_so_o_ultimo_pedaco():
    x = Item(0, "M", "A", "b", 1.0, 5.0, "um TikTok", partes=((1.0, 2.0), (4.0, 5.0)))
    y, _ = conferir_bordas(x, lambda s, e: [pal("TikTok", e - 0.5, e)] if e >= 5.04 else [pal("tik", e - 0.3, e)])
    assert y.partes == ((1.0, 2.0), (4.0, 5.04))
```

- [ ] **Step 2: Run** `uv run pytest -q tests/test_cortes.py -k "bordas or alarga or apara or vazia"` → FAIL (ImportError `conferir_bordas`).
- [ ] **Step 3: Implement** `conferir_bordas` (Ruling na alarga com vazio: sem palavra ouvida não alarga — só avisa).
- [ ] **Step 4: Run** `uv run pytest -q tests/test_cortes.py` → PASS.
- [ ] **Step 5: Commit** — `feat(worker): cortes confere as bordas pela retranscrição`

### Task 3: `render_trecho` com `partes`

**Files:** Modify `worker/src/staffy_worker/render.py:27-58`; Test `worker/tests/test_render.py`

**Interfaces:**
- Consumes: `Item.partes`.
- Produces: `render_trecho(...)` (mesma assinatura): com `partes`, um arquivo só com os pedaços emendados
  (vídeo e áudio cortados pelos mesmos tempos, cada pedaço com `fr()`), afade de 0,02 s em cada emenda; duração =
  soma dos pedaços. Sem `partes`, comando de hoje (b729178) intacto.

Abordagem: input `-ss fr(partes[0][0]) -t (fim − início + 0.5)`; `filter_complex` com `trim`/`atrim` relativos por
pedaço + `setpts`/`asetpts` + `concat`, depois `fps=30:round=down`, crop/scale; áudio do wav 48 kHz como hoje.

- [ ] **Step 1: Write the failing test**

```python
@pytest.mark.parametrize("ff", _ffmpegs())
def test_trecho_com_partes_emenda_sem_o_vazio(ff, video, tmp_path, monkeypatch):
    from staffy_worker import midia
    monkeypatch.setattr(midia, "FFMPEG", ff)
    src = video(dur=4.0, silencios=(0.5, 0.5))
    wav = tmp_path / "a.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-vn", "-ar", "48000", str(wav)], check=True)
    item = Item(0, "M", "A", "b", 0.5, 3.0, "x", partes=((0.5, 1.5), (2.5, 3.0)))
    v, a = info(render_trecho(item, 0, src, tmp_path / "t" / "c.mp4", audio=wav))
    assert abs(float(v["duration"]) - 1.5) < 0.5 / 30
    assert abs(float(a["duration"]) - float(v["duration"])) < 0.5 / 30
```

- [ ] **Step 2: Run** `uv run pytest -q tests/test_render.py -k partes` → FAIL (duração 2.5).
- [ ] **Step 3: Implement** o ramo `partes` em `render_trecho`.
- [ ] **Step 4: Run** `STAFFY_FFMPEG_EXTRA=<ffmpeg 9> uv run pytest -q tests/test_render.py tests/test_conferir.py` → PASS.
- [ ] **Step 5: Commit** — `feat(worker): trecho com pedaços emendados`

### Task 4: PRO usa cortes (+ referência Devocional e blusa morcego)

**Files:** Modify `worker/src/staffy_worker/normal.py:53-54,86-87`; Test `worker/tests/test_job.py`,
`worker/tests/test_cortes.py`

**Interfaces:**
- Consumes: `cortar_todos`, `conferir_bordas`, `transcrever.retranscrever`, `deps.whisper()`.
- Produces: em `normal.py`, `_cortar(itens, palavras, audio, pasta, deps) -> tuple[list[Item], list[str]]` que
  roda `cortar_todos` e depois `conferir_bordas` por item, com `ouvir = retranscrever(pasta.dir/"transcricao"/f"{fonte}.wav", s, e, deps.whisper(), fonte, dt)`
  (modelo carregado uma vez). Substitui `apertar` nos dois lugares (segmentar e itens novos do revisor); avisos
  entram nos avisos da etapa. `unico.py`/`avulso.py` não mudam.

- [ ] **Step 1: Write the failing tests**
  - `test_job.py::test_gancho_do_pro_sai_com_a_folga` — no harness existente (`bruto`, `deps`): sessão com
    "Gancho. <pausa 1,5 s> fala" → item G do `estado.json` com `s` ≤ início da 1ª palavra − 1,4.
  - `test_cortes.py::test_referencia_devocional` (`@pytest.mark.referencia`; bruto em
    `$STAFFY_DIAG_DIR/promax-devocional/bruto/*.mov`, transcrição em `.../_agente/*/transcricao/*.json`; pula sem):
    segmentar + `cortar_todos` + `conferir_bordas` com Whisper large → item de "Nesse ano de 2027" tem ≥ 2 partes
    e nenhuma parte cobre 67,0–68,5 s (o vazio de 1,8 s antes de "Garantindo"); nenhum item cobre 488–509 s
    (os "Módulo." soltos); nenhuma borda retranscrita começa/termina em palavra de `VARIANTES`.
  - `test_cortes.py::test_referencia_morcego_cores` (`referencia`, `CREATOROS_DIR` como `test_apertar.py`): item
    G 306,67–320,45 ("Vermelho… rosa…") com `cortar` → ≥ 2 partes, cada uma ouvindo sua cor.
- [ ] **Step 2: Run** `uv run pytest -q tests/test_job.py -k folga` → FAIL (s = 1ª palavra − 0,02).
- [ ] **Step 3: Implement** `_cortar` e a troca em `normal.py`.
- [ ] **Step 4: Run** `uv run pytest -q -m "not referencia"` → PASS; depois `uv run pytest -q -m referencia tests/test_cortes.py` → PASS (ou SKIP sem os brutos; anotar no ledger).
- [ ] **Step 5: Commit** — `feat(worker): PRO corta com o módulo de cortes`

### Task 5: PRO MAX — ferramenta `trecho` com `tipo`/`exato` e regras do agente

**Files:** Modify `worker/src/staffy_worker/promax/ferramentas.py:114-131,172-190`,
`worker/src/staffy_worker/promax/agente.py:29-30`, `worker/src/staffy_worker/promax/REGRAS_AGENTE.md`;
Test `worker/tests/test_ferramentas.py`, `worker/tests/test_agente.py`

**Interfaces:**
- Consumes: `cortar`, `conferir_bordas`, `transcrever.carregar`, `retranscrever`.
- Produces: `trecho(a, pasta)` com `a.tipo in {"G","M","F"}` (padrão `"M"`) e `a.exato` (0/1, padrão 0).
  `exato=0`: palavras de `transcricao/<fonte>.json`, energia do `_wav16`, `cortar` + `conferir_bordas` (Whisper
  de `a.modelo_dir`, carregado com `functools.cache`), com limite: começo ≥ fim da palavra anterior + 0,05 e fim ≤
  `e + ALARGA_MAX`. Resposta: `{"arquivo", "partes": [[s,e],...], "avisos": [...]}`. `exato=1`: corte `s`–`e` como
  hoje, com `"avisos": ["corte exato do agente"]`. CLI: `--tipo` (default M) e `--exato` (default 0) opcionais.
  `FERRAMENTAS["trecho"]` ganha `"tipo": str, "exato": int` e a descrição diz que o corte fino é da ferramenta.

- [ ] **Step 1: Write the failing tests**
  - `test_trecho_gancho_ganha_a_folga` — pasta com bruto sintético (`gerar_video` com silêncios) e transcrição
    salva com "Gancho." e uma fala 1,5 s depois → `partes`/arquivo começa em (fim de "Gancho." + 0,05), duração
    medida ≥ fala + 1,4.
  - `test_trecho_exato_respeita_o_pedido` → duração = `e − s` ± 1 quadro e aviso `"corte exato do agente"`.
  - `test_trecho_sem_palavras_corta_o_pedido` → s/e fora das palavras: corte pedido + aviso `sem palavras`.
  - `test_agente.py::test_trecho_tem_tipo_e_exato` → `FERRAMENTAS["trecho"][1]` contém `tipo` e `exato`.
  - `test_regras_sem_regra_antiga_de_pausa` → `REGRAS_AGENTE.md` não contém "não corte na pausa" e contém
    "tipo" e "exato".
- [ ] **Step 2: Run** `uv run pytest -q tests/test_ferramentas.py tests/test_agente.py -k "trecho or regras"` → FAIL.
- [ ] **Step 3: Implement** ferramenta, schema e regras (item 3 e 5 de "Como editar": o agente escolhe a fala e o
  tipo; a ferramenta faz a sílaba, a folga do gancho e os vazios; `exato=1` só quando a resposta mostrar o corte
  errado; `energia` fica para casos de dúvida).
- [ ] **Step 4: Run** `uv run pytest -q -m "not referencia"` → PASS.
- [ ] **Step 5: Commit** — `feat(worker): PRO MAX corta com o mesmo módulo (tipo, exato)`

### Task 6: Revisor — motivo no aviso e folga de tokens

**Files:** Modify `worker/src/staffy_worker/revisor.py:125-130,215-231`; Test `worker/tests/test_revisor.py`

**Interfaces:**
- Produces: aviso `f"revisor indisponível ({e}): lista original"` (texto do `ErroIA`, já traz
  "resposta cortada: max_tokens" quando é o caso); `max_tokens=min(16000, max(4000, 60 * len(frases)))`
  (limite não é cobrado; só o que ele escreve).

- [ ] **Step 1: Write the failing tests**
  - `test_revisor_indisponivel_diz_o_motivo` → IA falsa que levanta `ErroIA("resposta fora do formato Revisao: JSONDecodeError (resposta cortada: max_tokens)")`
    → aviso contém `"max_tokens"`.
  - `test_revisor_pede_folga_de_tokens` → IA falsa que registra `max_tokens`; com 100 frases → 6000; com 10 → 4000;
    com 400 → 16000.
- [ ] **Step 2: Run** `uv run pytest -q tests/test_revisor.py -k "motivo or folga"` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `uv run pytest -q -m "not referencia"` → PASS; ruff check/format limpos.
- [ ] **Step 5: Commit** — `fix(worker): revisor registra o motivo e tem folga de tokens`
