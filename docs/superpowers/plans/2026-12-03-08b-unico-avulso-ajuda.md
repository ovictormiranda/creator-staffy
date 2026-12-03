# Vídeo único, avulso e ferramentas de ajuda — plano de implementação (08b)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O worker do Mac edita também vídeo único e avulso, sobe os barrados escondidos dela, e o Victor libera/descarta/tenta de novo pelo app.

**Architecture:** O pipeline do 08a é por itens (G/M/F) → plano (`Video.seq`) → `render_todos` → `conferir_videos` → textos → `publicar`. Único e avulso só geram **outros itens e outro plano** (1 vídeo; + curtos no avulso) e reaproveitam o resto, com três chaves: normalizar áudio, conferir 1ª/última palavra, escrever textos. Barrado é publicado como vídeo com `status='barrado'` (banco esconde de quem não é operador); três funções de operador no banco + rotas + botões no Acervo/sessão.

**Tech Stack:** Python 3.12/uv (worker: ffmpeg, faster-whisper, numpy, opencv, httpx, boto3, anthropic, pydantic, pytest/ruff); SQL Supabase (testes `~/dbtest.sh`); Next.js 16 + Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-08b-unico-avulso-ajuda-design.md`

**Branch:** `unico-avulso-08b` (a partir de `acervo-07h`).

## Global Constraints

- Saída igual ao 08a: 1080x1920, 30 fps, HEVC, −14 LUFS (loudnorm 2 passos), AAC 48 kHz; escolhas com semente = `sessao_id`; Claude só pela API com JSON validado (pydantic), 1 nova tentativa.
- Regra dos 80% (`decidir_saida`) não muda; barrado conta como não passou; `n_videos` do aviso = só os não barrados.
- Barrado: nunca visível para dona/mentora (banco, consultas e `/api/media`); a creator não muda status de/para `barrado`.
- Ações de operador (`liberar_video`, `descartar_video`, `tentar_de_novo`): `SECURITY DEFINER`, `search_path=''`, só papel `operador`; rota 403 para dona/mentora.
- Copy: motivo de cena não achada `não achei a cena N: '<o_que>'`; log `observação não atendida: <obs>` e `não achei curto bom`; botões "Liberar", "Descartar", "Tentar de novo".
- `creatoros/` só leitura (`prototype/multiplicacao/curtos.py`, `produto/app/PROCESSAMENTO.md`).
- Bruto nunca apagado; descartar = lixeira (`na_lixeira_em`), não delete.

## Review Focus

1. Dona abre `/api/media/video/<id>` de um barrado pelo link → 404 (Task 1: teste SQL de leitura; Task 7: rota usa o cliente dela).
2. Avulso sem `cortes` com 2 arquivos → um vídeo só, emendado na ordem de envio, sem conferência de palavra (Task 5).
3. Único gravado pelo app sem tentativa marcada como boa → usa a última de cada cena (Task 4).
4. "Tentar de novo" num job `precisa_ajuda` só com barrados → barrados vão para a lixeira e a nova rodada não duplica vídeos nem reaproveita a pasta antiga (Task 1 e Task 2).
5. Liberar 3 barrados em menos de um minuto → um aviso só para ela, com "3 vídeos" (Task 1).

---

### Task 1: Banco — barrado, ações do operador, rodada

**Files:** Create `supabase/migrations/20261209000100_ajuda.sql`, `supabase/tests/97_ajuda.test.sql`; Modify `app/src/lib/supabase/database.types.ts`.

**Interfaces — Produces:**
- `videos.status` CHECK aceita `barrado`. `privado.opera_na_creator(p_creator uuid) → boolean` (membro com papel `operador`).
- Política `RESTRICTIVE` de leitura em `videos`: `status <> 'barrado' OR privado.opera_na_creator(creator_id)`.
- Gatilho `BEFORE UPDATE` em `videos`: quando `current_user = 'authenticated'` e o status muda de ou para `barrado` → erro `insufficient_privilege`. `revisar_video` recusa vídeo `barrado` (`check_violation`).
- `jobs.rodada int NOT NULL DEFAULT 0`.
- `publicar_videos` recriada: cada item de `p_videos` pode ter `status` (`pendente` padrão | `barrado`) e `motivo`; outro status → `check_violation`; `n_videos` do aviso = itens não barrados; resto igual (inclui `job_id`).
- `liberar_video(p_video uuid) → void` (operador): `barrado` → `pendente`, `motivo` NULL, evento `liberar`; aviso da dona: `privado.avisar_job(job, 'pronto', NULL, n)` com `n` = 1 + `n_videos` do aviso ainda não enviado do mesmo job (0 se já enviado ou outro tipo); vídeo que não é barrado → `check_violation`. Sessão `validado` → volta a `gravado` com o cronômetro somando (mesma regra do `reeditar_sessao`: `[val_fim, null]` em `config.pausas.val`, tira `val_fim`); `validando` fica como está.
- `descartar_video(p_video uuid, p_motivo text) → void` (operador): `na_lixeira_em = now()`, evento `descartar` (motivo até 300, opcional).
- `tentar_de_novo(p_job uuid) → void` (operador): só `erro`, ou `precisa_ajuda` sem vídeo do job fora de `barrado` e fora da lixeira (`check_violation` `tem_videos`); barrados do job → lixeira; job → `na_fila`, `tentativas=0`, `retomadas=0`, `etapa/progresso/worker/iniciado_em/terminado_em = NULL`, `proxima_em=now()`, `rodada=rodada+1`, log + `{"etapa":"tentar_de_novo"}`.
- `brutos_liberaveis`/`privado.liberaveis`: sessão com vídeo `barrado` fora da lixeira não é liberável.

- [ ] **Step 1: `97_ajuda.test.sql`** (padrão do 95/96): dona não lê barrado (`SELECT count(*)` = 0) e operador lê; dona `UPDATE videos SET status='pendente'` num barrado → falha, e `UPDATE … SET status='barrado'` num pendente → falha; `revisar_video` num barrado → falha; `publicar_videos` com 2 pendentes + 1 barrado (motivo "palavra") → 3 vídeos, aviso `n_videos=2`; `liberar_video` 3 vezes seguidas → aviso não enviado com `n_videos=3`, tipo `pronto`, evento `liberar` ×3; liberar numa sessão `validado` → sessão `gravado`, sem `val_fim`, última pausa `[val_fim_antigo, null]`; dona chamando `liberar_video`/`descartar_video`/`tentar_de_novo` → `insufficient_privilege`; `descartar_video` → `na_lixeira_em` preenchido, evento; `tentar_de_novo` em `precisa_ajuda` com 1 pendente → `tem_videos`; só com barrados → barrados na lixeira, job `na_fila`, `rodada=1`; `brutos_liberaveis` ignora sessão com barrado.
- [ ] **Step 2:** `~/dbtest.sh` → 97 falha.
- [ ] **Step 3:** Migração (copiar `publicar_videos` de `20261208000100_acervo.sql`, `revisar_video` e `privado.liberaveis` das migrações 07d, mudando só o dito).
- [ ] **Step 4:** `~/dbtest.sh` → 00–97 ✓.
- [ ] **Step 5:** `database.types.ts` (`jobs.rodada`, 3 RPCs); `npm run typecheck`; commit `feat(08b): banco — barrado e ações do operador`.

### Task 2: Worker — barrados sobem, rodada na pasta

**Files:** Modify `worker/src/staffy_worker/publicar.py`, `worker/src/staffy_worker/job.py`, `worker/src/staffy_worker/pasta.py` (se o nome da pasta vier dali); Test `worker/tests/test_job.py`, `worker/tests/test_base.py` (onde `publicar` é testado).

**Interfaces — Produces:**
- `publicar(job, status, videos: list[dict], resumo, r2, banco, pasta) -> int` — cada `videos[i]` = `{n, final, capa, nome, fala, duracao_s, textos, status: "pendente"|"barrado", motivo: str|None}`; sobe todos; repassa `status`/`motivo` ao banco.
- Pasta do job: `Pasta(work_dir, f"{job['id']}-{job.get('rodada', 0)}")`; ao abrir, apaga pastas do mesmo job com outra rodada.
- `job.py`: textos são escritos para **todos** os vídeos montados (bons e barrados); vídeo sem texto (lote falhou) vai como barrado `textos indisponíveis`; vídeos barrados nas conferências vão como `barrado` com o motivo.

- [ ] **Step 1:** Testes: `test_publicar_manda_barrado_com_motivo` (fake r2/banco: 3 vídeos, 1 barrado → 3 uploads, payload com `status`/`motivo`); `test_rodada_nova_comeca_do_zero` (pasta `<id>-0` com estado.json existe; job com `rodada=1` usa `<id>-1` e `<id>-0` some); no `test_job.py` sintético, um vídeo forçado a barrar (deps.ver devolvendo motivo para ele) aparece no `publicar` com `status="barrado"`.
- [ ] **Step 2:** `uv run --frozen pytest -q tests/test_base.py tests/test_job.py` → falham.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Passam; `ruff check` + `ruff format --check`; commit `feat(08b): worker sobe barrados e respeita a rodada`.

### Task 3: Worker — ramo por tipo, com as três chaves

**Files:** Create `worker/src/staffy_worker/fluxo.py`; Modify `worker/src/staffy_worker/job.py`, `render.py`, `conferir_job.py`; Test `worker/tests/test_render.py`, `worker/tests/test_job.py`.

**Interfaces — Produces:**
- `@dataclass(frozen=True) class Fluxo: itens: list[Item]; plano: list[Video]; normalizar: bool = True; checar_palavras: bool = True; textos: bool = True; forcar_barrado: dict[int, str] = {}; nomes: dict[int, str] = {}; contexto_textos: dict = {}; avisos: list[str] = []` em `fluxo.py` (`forcar_barrado`: n → motivo que barra mesmo passando; `nomes`: n → nome do vídeo, senão `nome_do_video`; `contexto_textos` soma ao contexto do Claude, ex. `{"observacoes": obs}`).
- `job.py`: depois de baixar/transcrever, `fluxo = fluxo_normal(...) | fluxo_unico(...) | fluxo_avulso(...)` por `sessao["tipo"]`; o resto (montar, conferir, textos, publicar) usa o `Fluxo`. Tipo desconhecido → `ErroDefinitivo`.
- `render_todos(..., normalizar: bool = True)`: `False` pula o loudnorm (mantém o nível, ainda AAC 48 kHz estéreo).
- `conferir_videos(..., checar_palavras: bool = True)`: `False` pula a 1ª/última palavra; trecho com `texto` vazio nunca confere palavra.
- `Item.tipo` aceita também `"C"` (cena/curto: sem numeração G/M/F no nome).

- [ ] **Step 1:** Testes: `test_render_sem_normalizar_mantem_nivel` (trecho de tom a −30 LUFS sai entre −32 e −28 com `normalizar=False` e perto de −14 com `True`); `test_conferir_pula_palavra` (fake `deps.ver` nunca chamado com `checar_palavras=False` nem para texto vazio); `test_job.py` sessão normal continua dando os mesmos vídeos (regressão) e `tipo="xyz"` → erro definitivo.
- [ ] **Step 2:** Falham.
- [ ] **Step 3:** Extrair o miolo da sessão normal para `fluxo_normal(sessao, brutos, palavras, audio, origens, pasta, deps) -> Fluxo` sem mudar comportamento; aplicar as chaves.
- [ ] **Step 4:** Passam (inclui o `test_job.py` inteiro, ~60 s); ruff; commit `refactor(08b): fluxo por tipo de sessão`.

### Task 4: Vídeo único

**Files:** Create `worker/src/staffy_worker/unico.py`, `worker/tests/test_unico.py`; Modify `worker/src/staffy_worker/decisoes.py`, `takes.py` (`TIPO` ganha `"cena": "C"`).

**Interfaces:**
- Consumes: `Fluxo` (Task 3).
- Produces: `fluxo_unico(sessao, brutos, palavras, origens, pasta, deps) -> Fluxo` — 1 vídeo (`n=1`, nome `"Único · <formato_nome>"`), itens tipo `C` na ordem de `config.beats`; `forcar_barrado={1: "não achei a cena N: '<o_que>'"}` para a 1ª cena faltando (as achadas são montadas mesmo assim); nenhuma cena achada → `ErroDefinitivo("não achei nenhuma cena do vídeo único")`.
- Takes do app (`meta.take.parte == "cena"`, `k` = índice da cena, base 0): a tentativa com `boa=true`, senão a de maior `tentativa`; bordas com as margens de `takes.py`.
- Bruto longo: `decisoes.alinhar_cenas(ia, beats: list[dict], frases: list[dict]) -> list[tuple[float, float] | None]` — `frases` = `{s, e, texto}` agrupadas da transcrição por pausa ≥ 0,7 s; o Claude devolve, para cada cena, o trecho da **última** tentativa (ou a que vem logo depois de "essa é a boa"; a frase "essa é a boa" não entra) ou `null`; JSON validado; depois `apertar` como no normal.

- [ ] **Step 1:** `test_unico.py`: takes do app — cena 0 com tentativas 1 e 2 (nenhuma boa) → usa a 2; cena 1 com tentativa 1 boa e 2 → usa a 1; bruto longo com IA falsa devolvendo `[(1.0, 3.0), None, (8.0, 9.5)]` → 2 itens e `forcar_barrado == {1: "não achei a cena 2: '<o_que da 2>'"}`; tudo `None` → `ErroDefinitivo`; `alinhar_cenas` com resposta fora do esquema 2 vezes → `ErroIA`.
- [ ] **Step 2:** Falham.
- [ ] **Step 3:** Implementar (prompt de `alinhar_cenas` com as cenas `{n, cena, o_que}` e as frases numeradas; semente = sessão).
- [ ] **Step 4:** Passam; ruff; commit `feat(08b): vídeo único`.

### Task 5: Avulso

**Files:** Create `worker/src/staffy_worker/avulso.py`, `worker/tests/test_avulso.py`; Modify `worker/src/staffy_worker/decisoes.py`, `textos.py` (contexto `observacoes`).

**Interfaces:**
- Consumes: `Fluxo` (Task 3); `achar_curtos` (Task 6, chamado só quando `curto`).
- Produces: `fluxo_avulso(sessao, brutos, palavras, audio, origens, pasta, deps) -> Fluxo` com `o = config.pedido.o_que`, `obs = config.pedido.obs`:
  - brutos na ordem de `ordem`;
  - `cortes=false` → 1 item por bruto, inteiro (0 → duração), `checar_palavras=False`;
  - `cortes=true` → frases (pausa ≥ 0,7 s) de cada bruto na ordem; `decisoes.cortes_avulso(ia, frases, obs) -> list[int]` devolve os índices que ficam (**em ordem crescente**; resposta fora de ordem → reordenada, nunca reordena a fala); `apertar` nos itens;
  - `normalizar = o.audio`; `textos = o.textos`; `contexto_textos = {"observacoes": obs}`;
  - vídeo principal `n=1` nome `"Avulso"`; curtos `n=2,3` nome `"Curto 1"`, `"Curto 2"`;
  - `obs` com pedido que o worker não faz: `decisoes.cortes_avulso` devolve também `nao_atendido: str | None` → `avisos += ["observação não atendida: <texto>"]`.
- `textos.py`: `observacoes` entra no contexto como "pedido da creator (seguir à risca)".

- [ ] **Step 1:** `test_avulso.py`: `cortes=false` com 2 brutos (ordem 2 e 1) → 2 itens na ordem 1, 2, cada um do início ao fim, `checar_palavras is False`; `cortes=true` com IA falsa devolvendo `[3, 0, 2]` → itens das frases 0, 2, 3 nessa ordem; `audio=false` → `normalizar is False`; `textos=false` → `textos is False`; `nao_atendido="trocar a música"` → aviso `"observação não atendida: trocar a música"`; `curto=true` com `achar_curtos` falso devolvendo `[]` → só o principal e aviso `"não achei curto bom"`.
- [ ] **Step 2:** Falham.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Passam; ruff; commit `feat(08b): avulso`.

### Task 6: Curtos sem fala

**Files:** Create `worker/src/staffy_worker/curtos.py`, `worker/tests/test_curtos.py`.

**Interfaces — Produces:** `achar_curtos(origem: Path, palavras: list[Palavra], n_max: int = 2, semente: str = "") -> list[tuple[float, float]]` — trechos sem fala (sem palavra a menos de 0,3 s) de 4 a 9 s, pontuados pela imagem como no `curtos.py` do protótipo (10 fps, 180x320: movimento médio sem corte brusco, nitidez, sem quadro escuro), os `n_max` melhores sem sobreposição; trecho com pontuação abaixo do mínimo não entra; depois o Claude olha a folha de contato de cada um (`decisoes.revisar_folha`) e o reprovado sai.

- [ ] **Step 1:** `test_curtos.py` com vídeos sintéticos do ffmpeg (`testsrc2` em movimento, `color=black`): trecho preto nunca é escolhido; trecho com fala no meio nunca é escolhido; sem trecho bom → `[]`; dois trechos bons → os 2, sem sobreposição; mesma semente → mesmo resultado.
- [ ] **Step 2:** Falham.
- [ ] **Step 3:** Implementar (portar a pontuação do `curtos.py`, sem as marcações faladas COMEÇA/FIM/CURTO).
- [ ] **Step 4:** Passam; ruff; commit `feat(08b): cortes curtos sem fala`.

### Task 7: App — barrado escondido e ferramentas do operador

**Files:** Create `app/src/lib/operador/rotas.ts`, `app/src/lib/operador/deps.ts`, `app/src/lib/operador/rotas.test.ts`, `app/src/app/api/operador/[acao]/route.ts`, `app/src/app/app/acervo/_componentes/Barrados.tsx`; Modify `app/src/lib/acervo/tipos.ts`, `regras.ts`, `consultas.ts`, `app/src/lib/revisao/consultas.ts` (`videosDaSessao` sem barrado), `app/src/lib/estudio/consultas.ts` (sem barrado), `app/src/app/app/acervo/_componentes/DetalhesTecnicos.tsx`, `Editados.tsx`, `acervo.test.tsx`.

**Interfaces:**
- Consumes: `liberar_video`, `descartar_video`, `tentar_de_novo` (Task 1).
- Produces: `POST /api/operador/{liberar|descartar|tentar}` com `{videoId}` / `{videoId, motivo?}` / `{jobId}` → 200 `{ok:true}`; 409 `{erro:"tem_videos"}` no tentar; 403 se não for operador; 400 Zod.
- `VideoA.status` inclui `"barrado"` e `VideoA.motivo: string | null`; `regras.ts`: contadores, painel, edições e Editados ignoram `barrado` (helper `paraEla(v)`); `barradosDoJob(jobId, videos) -> VideoA[]`.
- `DetalhesTecnicos` ganha `barrados: VideoA[]` e `podeTentar: boolean`: lista `Barrados` (capa, `<video controls preload="none" src="/api/media/video/<id>">`, n.º, motivo, "Liberar", "Descartar"), e "Tentar de novo" quando `podeTentar` (job `erro`, ou `precisa_ajuda` sem vídeo `paraEla`).
- `Editados`: operador vê "Descartar" em cada vídeo (confirmação "Descartar este vídeo? Ele vai para a lixeira.").

- [ ] **Step 1:** Testes: `rotas.test.ts` (sucesso das 3; dona/mentora → 403; `tem_videos` → 409; corpo inválido → 400); `regras.test.ts`: barrado fora de `contadores`, `painel` e `edicoes`, e dentro de `barradosDoJob`; `acervo.test.tsx`: operador vê o barrado com o motivo e "Liberar" (chama `/api/operador/liberar` e o vídeo sai da lista de barrados e entra nos Editados como "Para revisar"); dona não vê barrado em lugar nenhum; "Tentar de novo" só com job `erro`/`precisa_ajuda` sem vídeo dela; "Descartar" nos Editados só para operador.
- [ ] **Step 2:** Falham.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npx vitest run lib app` (em partes, como no 07h), lint, typecheck; commit `feat(08b): ferramentas do operador no app`.

### Task 8: Conferência final

- [ ] **Step 1:** `~/dbtest.sh`, worker `uv run --frozen pytest -q` + ruff, app vitest (lib, app, design-system), lint, typecheck — tudo verde.
- [ ] **Step 2:** `docs/architecture.md` (seção 08b: tipos, barrado, operador) e roteiro (08b feito no branch); commit.
- [ ] **Step 3:** Victor: `git push -u origin unico-avulso-08b`, `npx supabase db push --remote` (staging), `bash worker/scripts/instalar.sh`. No preview: 1 avulso curto (com cortes, áudio, textos e curto) e 1 vídeo único pelo app e 1 gravado como hoje; "Tentar de novo" numa sessão único/avulso que o 08a recusou; liberar um barrado (ela recebe o aviso), descartar um vídeo.
- [ ] **Step 4:** Revisão final (Opus) do branch; uma rodada de correções; aprovação do Victor.
