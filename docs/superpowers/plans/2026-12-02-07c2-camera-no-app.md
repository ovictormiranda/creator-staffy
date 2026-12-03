# Gravar pelo app (07c2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jeito 1 de gravar: câmera frontal no app com o roteiro num bloco arrastável (texto parado ou teleprompter), um arquivo por tentativa de take, guardado no aparelho enquanto grava, registrado no servidor ao parar e enviado pela fila do 07c1.

**Architecture:** Lógica pura em `lib/gravacao/` (navegação, tentativas), navegador em `lib/gravacao/` (guarda em OPFS, câmera/gravador, registro do take), servidor reaproveita `upload/iniciar` (agora aceita `gravando` e a marca `take`) e ganha a ação `sessao/boa`. A tela `GravarPeloApp` entra na etapa `gravando` quando este aparelho escolheu o jeito 1; os outros aparelhos seguem com `RoteiroGravacao`.

**Tech Stack:** Next.js 16, React 19, Supabase (RLS), Zod 4, Vitest + Testing Library, OPFS, MediaRecorder.

**Spec:** `docs/superpowers/specs/2026-12-02-07c2-camera-no-app-design.md` (telas: artifact "07c2 · tela de gravação")

## Global Constraints

- Branch `camera-07c2` (sobre `teste-aparelho-07c0`); o 07c0 vai para a produção junto.
- Jeito 3 inalterado; jeito 1 só quando `aoVivo()` diz câmera + gravador + armazenamento (OPFS).
- Câmera: `restricoesDaCamera()` do 07c0; taxa pedida `videoBitsPerSecond` = 40_000_000 se o menor lado ≥ 2160, senão 16_000_000; `MediaRecorder.start(1000)` (pedaços de 1 s escritos no OPFS).
- Prévia espelhada (`transform: scaleX(-1)` só no `<video>`); arquivo não espelhado.
- Wake Lock enquanto a tela de gravação estiver aberta; faixas paradas ao sair.
- Marca do take (`meta.take`): `{ jeito: 1, cenario: number, parte: "gancho"|"corpo"|"final"|"cena", k: string, n: string, tentativa: number, boa: boolean, incompleta?: boolean, largura?, altura?, qps?, mbps?, duracaoS? }`.
- Nome do arquivo: `c{cenario}-{parte}-{n}-t{tentativa}.mp4` (ou `.webm` conforme o formato), sem espaços.
- Fila pausa durante a gravação de um take (`envios.pausar()/retomar()`), anda entre takes.
- Aviso de espaço: menos de 2000 MB livres antes de abrir a câmera.
- Aviso no Safari (não instalado): "Instale na Tela de Início para não perder takes guardados no aparelho."
- Posição do bloco, modo (parado/tele) e velocidade do teleprompter guardados em `localStorage` (`cs-bloco-pos`, `cs-bloco-modo`, `cs-tele-vel`), com try/catch.
- Textos em português do Brasil.

## Review Focus

1. App recarrega no meio da sessão com tentativas no OPFS (completas e uma incompleta): ao voltar, todas reaparecem e entram na fila, nenhuma duplica no servidor — teste na Task 5 e Task 10.
2. "Descartar" de tentativa já registrada (bruto "enviando") ou já enviada: some do aparelho e o bruto vai para a lixeira/cancelado; não bloqueia "Mandar" — teste na Task 7.
3. Sem internet ao parar: tentativa fica guardada sem registro e é registrada quando a fila rodar — teste na Task 7.
4. Navegação nos limites (primeiro take do primeiro cenário, último do último, cenário sem módulos, vídeo único) não quebra nem pula — teste na Task 2.
5. Sair da tela durante uma gravação: gravador para, o que já foi escrito vira tentativa incompleta, câmera desliga — teste na Task 9.

---

### Task 1: Ajustes do teste do aparelho

**Files:** Modify `app/src/lib/aparelho/capacidades.ts`, `capacidades.test.ts`, `medir.ts`, `medir.test.ts`, `tipos.ts`, `app/src/app/app/mais/_componentes/TestesDosAparelhos.tsx`, `mais.test.tsx`

**Interfaces:**
- Produces: `AoVivo` ganha `armazenamento: boolean`; `aoVivo(..., temOpfs = typeof navigator?.storage?.getDirectory === "function")`; `jeitosDeGravar` exige `camera && gravador && armazenamento` para o jeito 1; `rotuloDoAparelho` usa `Version/X(.Y)` para iOS no Safari quando existir; `ESTADO_LEGIVEL: Record<Estado, string>` (`ok`→"ok", `nao_suportado`→"não suportado", `negado`→"negado", `erro`→"erro").
- [ ] **Step 1: Failing tests:** `rotuloDoAparelho(UA_IOS27 /* "iPhone OS 18_7 … Version/27.0.1 Mobile" */, false)` → `"iPhone · iOS 27.0 · Safari"`; app instalado (UA sem `Version/`) continua com o `OS x_y`; `jeitosDeGravar({ camera: true, gravador: true, janela: false, armazenamento: false }, null)` → `[{ jeito: 3 }]`; detalhe do operador mostra "não suportado".
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npx vitest run src/lib/aparelho src/app/app/mais` PASS. **Step 5:** commit `fix(07c2): ajustes do teste do aparelho (versão do iOS, armazenamento, textos)`.

### Task 2: Navegação dos takes — `lib/gravacao/navegacao.ts`

**Files:** Create `app/src/lib/gravacao/navegacao.ts`, `navegacao.test.ts`

**Interfaces:**
- Consumes: `plano(sessao): Cenario[]` e `Take` de `lib/preparacao/regras`.
- Produces:
  ```ts
  export type Parte = "gancho" | "corpo" | "final" | "cena";
  export interface Posicao { cenario: number; parte: Parte; i: number } // cenario a partir de 1
  export interface Passo extends Posicao { take: Take; total: number }   // total = takes da parte
  export function partesDe(c: Cenario): Parte[]                           // ordem g→m→c; único: ["cena"]; só partes não vazias
  export function passo(cs: Cenario[], p: Posicao): Passo
  export function proximo(cs: Cenario[], p: Posicao): Posicao | null      // fim da parte → próxima parte → próximo cenário
  export function anterior(cs: Cenario[], p: Posicao): Posicao | null
  export function trocarCenario(cs: Cenario[], p: Posicao, d: 1 | -1): Posicao | null // primeira parte do outro cenário, i=0
  export function trocarParte(cs: Cenario[], p: Posicao, d: 1 | -1): Posicao | null   // dentro do cenário, i=0
  export function primeiroNaoFeito(cs: Cenario[], feitos: Record<string, boolean>): Posicao
  ```
- [ ] **Step 1: Failing tests** com um plano de 2 cenários (c1: g=[G1,G2], m=[M1], c=[F1]; c2: g=[G3], m=[], c=[F2]) e um único (cenas=[b0,b1]): `proximo` de G2→M1, de F1→{cenario 2, gancho, 0}, de F2→null; `anterior` de {c2,gancho,0}→F1 e do primeiro→null; `trocarParte` em c2 pula a parte vazia (gancho→final); `trocarCenario(…,-1)` no primeiro→null; `primeiroNaoFeito` com G1,G2 feitos → M1; tudo feito → último take; único usa parte "cena".
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** commit `feat(07c2): navegação dos takes`.

### Task 3: Tentativas e marca — `lib/gravacao/tentativas.ts`

**Files:** Create `app/src/lib/gravacao/tentativas.ts`, `tentativas.test.ts`

**Interfaces:**
- Consumes: `Parte`, `Posicao` (Task 2).
- Produces:
  ```ts
  export interface MarcaTake { jeito: 1; cenario: number; parte: Parte; k: string; n: string; tentativa: number; boa: boolean; incompleta?: boolean; largura?: number; altura?: number; qps?: number; mbps?: number; duracaoS?: number }
  export const esquemaMarcaTake: z.ZodType<MarcaTake>          // strictObject, limites: n/k ≤ 40, tentativa 1..99, números finitos ≥ 0
  export function nomeDoArquivo(m: Pick<MarcaTake,"cenario"|"parte"|"n"|"tentativa">, formato: string): string
  export function proximaTentativa(existentes: Pick<MarcaTake,"k"|"tentativa">[], k: string): number
  export function marcarBoa<T extends { id: string; marca: MarcaTake }>(lista: T[], id: string): T[]   // uma boa por k
  ```
- [ ] **Step 1: Failing tests:** `nomeDoArquivo({cenario:1,parte:"gancho",n:"G3",tentativa:2},"video/mp4")` → `"c1-gancho-G3-t2.mp4"`; webm → `.webm`; `n` com espaço/acentos (`"1. Abertura"`) vira `"1-abertura"`; `proximaTentativa` com t1,t2 de G3 e t1 de G4 → 3 para G3; `marcarBoa` desmarca a outra do mesmo k e não mexe em outro k; `esquemaMarcaTake` recusa campo extra e `tentativa: 0`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** commit `feat(07c2): tentativas e marca do take`.

### Task 4: Servidor — `iniciar` com take e ação `boa`

**Files:** Modify `app/src/lib/upload/rotas.ts`, `rotas.test.ts`, `app/src/lib/upload/deps.ts`, `app/src/lib/preparacao/rotas.ts`, `rotas.test.ts`, `deps.ts`, `app/src/lib/preparacao/brutos.ts`; Create `supabase/tests/92_take.test.sql` (se a escrita de `meta` passar pelo RLS)

**Interfaces:**
- Consumes: `esquemaMarcaTake` (Task 3).
- Produces: `iniciar` aceita `take?: MarcaTake` e a etapa `gravando` (além das atuais); `deps.brutos.criar` recebe `meta?: { take: MarcaTake }`; nova ação `POST /api/sessao/boa` `{ brutoId, boa: boolean }` → 200 `{ ok: true }` — põe `meta.take.boa` neste bruto e tira dos outros brutos da mesma sessão com o mesmo `meta.take.k` (deps `marcarBoa(brutoId, boa)`, cliente de quem está logado); mentora 403. Nova ação `POST /api/sessao/lixeira` `{ brutoId }` → põe `deleted_at` e `na_lixeira_em` num bruto **enviado** desta sessão (o que ainda está enviando continua indo por `upload/cancelar`); mentora 403. Cliente: `marcarBoaNoServidor(brutoId: string, boa: boolean): Promise<void>` e `brutoParaLixeira(brutoId: string): Promise<void>` em `lib/preparacao/brutos.ts`. `BrutoDaSessao` ganha `take?: MarcaTake`.
- [ ] **Step 1: Failing tests:** `iniciar` com status `gravando` → 200 e `criar` chamado com `meta.take`; `take` com campo extra → 400; status `preparando` → 409; `boa` 200 e deps chamadas; `boa` pela mentora → 403; `lixeira` 200 e o bruto some de `brutos`; `brutos` devolve `take`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npx vitest run src/lib/upload src/lib/preparacao` PASS (+ `bash ~/dbtest.sh` se houver SQL). **Step 5:** commit `feat(07c2): servidor registra o take e a tentativa boa`.

### Task 5: Guarda no aparelho — `lib/gravacao/guarda.ts`

**Files:** Create `app/src/lib/gravacao/guarda.ts`, `guarda.test.ts`

**Interfaces:**
- Consumes: `MarcaTake`, `nomeDoArquivo` (Task 3).
- Produces (OPFS em `takes/<sessaoId>/<nome>` + `<nome>.json` com `{ marca, formato, registrado: boolean }`; raiz injetável):
  ```ts
  export interface Guardado { sessaoId: string; nome: string; marca: MarcaTake; formato: string; registrado: boolean }
  export interface Escritor { escrever(pedaco: Blob): Promise<void>; fechar(m: Partial<MarcaTake>): Promise<File>; abortar(): Promise<void> }
  export function criarGuarda(raiz?: () => Promise<FileSystemDirectoryHandle>): {
    abrir(sessaoId: string, marca: MarcaTake, formato: string): Promise<Escritor>  // grava o .json com incompleta: true antes do 1º pedaço
    listar(sessaoId: string): Promise<Guardado[]>                                  // inclui incompletas; ignora arquivo sem .json
    arquivo(sessaoId: string, nome: string): Promise<File>
    marcar(sessaoId: string, nome: string, m: Partial<Guardado>): Promise<void>     // ex.: registrado, marca.boa
    apagar(sessaoId: string, nome: string): Promise<void>
  }
  export const guarda: ReturnType<typeof criarGuarda>
  ```
- [ ] **Step 1: Failing tests** com um OPFS falso em memória (handles com `getDirectoryHandle/getFileHandle/createWritable/removeEntry/values`): abrir → escrever 3 pedaços → fechar → `arquivo()` tem os bytes na ordem e o `.json` sem `incompleta`; abrir + escrever + sem fechar → `listar` traz `incompleta: true`; `apagar` remove os dois; `listar` de outra sessão vazia; `marcar` persiste `registrado: true`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (`createWritable({ keepExistingData: true })` + `seek(size)` por pedaço, ou um writable aberto até `fechar`). **Step 4:** PASS. **Step 5:** commit `feat(07c2): guarda dos takes no aparelho`.

### Task 6: Câmera e gravador do take — `lib/gravacao/camera.ts`

**Files:** Create `app/src/lib/gravacao/camera.ts`, `camera.test.ts`

**Interfaces:**
- Consumes: `abrirCamera`, `pararTudo` (07c0 `medir.ts`), `escolherFormato` (07c0), `Escritor` (Task 5).
- Produces:
  ```ts
  export function taxaPara(largura?: number, altura?: number): number           // 40e6 se min ≥ 2160, senão 16e6
  export interface TakeGravando { parar(): Promise<{ duracaoS: number; bytes: number }>; cancelar(): Promise<void> }
  export function gravarTake(stream: MediaStream, escritor: Escritor, opcoes: { formato: string; taxa: number; Rec?: typeof MediaRecorder; agora?: () => number }): TakeGravando
  ```
  `start(1000)`; cada `dataavailable` → `escritor.escrever` em fila (ordem garantida); `parar` espera o último pedaço e devolve a duração medida por `agora()` (não pelos metadados) e os bytes; erro do gravador → `cancelar`.
- [ ] **Step 1: Failing tests** com `MediaRecorder` falso: `taxaPara(3840,2160)` → 40e6, `taxaPara(1920,1080)` → 16e6, `taxaPara()` → 16e6; gravar emite 3 pedaços → escritor recebe na ordem mesmo com escrita lenta; `parar` com `agora` falso (0→9000) → `duracaoS: 9`; gravador com `state === "inactive"` não chama `stop` de novo (sem exceção).
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** commit `feat(07c2): gravador do take`.

### Task 7: Registro e fila — `lib/gravacao/registro.ts` + pausa na fila

**Files:** Create `app/src/lib/gravacao/registro.ts`, `registro.test.ts`; Modify `app/src/lib/upload/enviador.ts` (`OpcoesEnvio.liberado?`, `iniciar` manda `take`), `app/src/lib/preparacao/envios.ts` (`adicionar(sessaoId, arquivos, opcoes?: { take?: MarcaTake; aoEnviar?(): void })`, `pausar()`, `retomar()`), testes de ambos.

**Interfaces:**
- Consumes: `guarda` (Task 5), `marcaDe`/`enviarArquivo` (plano 06), `envios` (07c1), `MarcaTake` (Task 3).
- Produces:
  - `registrarTake(g: Guardado, f: File, deps: { api, guardado }): Promise<"ok" | "offline">` — chama `iniciar` com `take` e grava o `brutoId` na chave `marcaDe(sessaoId, f)` (assim `enviarArquivo` retoma esse bruto); em erro de rede devolve `"offline"` sem lançar.
  - `filaDosTakes(sessaoId: string, deps?): Promise<void>` — lista o guardado, registra os não registrados (quando online), e põe na fila (`envios.adicionar` com `take` e `aoEnviar` que apaga do OPFS só depois de "enviado").
  - `descartar(g: Guardado | { brutoId: string }, deps?)` — guardado e não enviado: se registrado, `tirarBruto(brutoId)` (cancela) e remove a chave; sempre apaga do OPFS e tira da fila. Já enviado (só no servidor): `brutoParaLixeira(brutoId)`.
  - `enviarArquivo` espera `opcoes.liberado?.()` antes de cada parte; `envios.pausar()` faz o `liberado` esperar até `retomar()`.
- [ ] **Step 1: Failing tests:** registrar chama `iniciar` uma vez e a chave fica gravada, e `enviarArquivo` depois chama `estado` (não `iniciar`) — sem duplicar; offline → `"offline"` e `registrado` continua false; `filaDosTakes` com 2 guardados (1 registrado, 1 não) registra só o segundo e enfileira os dois; após "enviado" o arquivo some do OPFS; pausado → nenhuma parte sai até `retomar()`; descartar registrado chama `tirarBruto` e apaga; descartar enviado chama `brutoParaLixeira`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npx vitest run src/lib/gravacao src/lib/upload src/lib/preparacao/envios.test.ts` PASS. **Step 5:** commit `feat(07c2): registro dos takes e fila com pausa`.

### Task 8: Bloco do roteiro — `BlocoRoteiro.tsx`

**Files:** Create `app/src/app/app/sessao/_componentes/gravar/BlocoRoteiro.tsx`, `Teleprompter.tsx`, `bloco.test.tsx`; CSS em `app/src/app/app/sessao/_componentes/gravar/gravar.css`

**Interfaces:**
- Consumes: `Passo`, `Posicao` (Task 2).
- Produces: `BlocoRoteiro({ passo, modo, gravando, aoModo, aoIr }: { passo: Passo; modo: "parado" | "tele"; gravando: boolean; aoModo(m): void; aoIr(a: "cenario-" | "cenario+" | "parte-" | "parte+" | "anterior" | "proximo"): void })`. Cabeçalho `Cenário {c} · {Gancho|Corpo|Final|Cena} · {n} de {total}`; parado: fala + ação (sem headline); tele: `Teleprompter({ texto, rodando, velocidade, aoVelocidade })` rola a partir de `rodando=true` (requestAnimationFrame), recomeça quando o texto muda; velocidade em px/s, padrão 40, passos de 10, min 10, max 120, guardada em `cs-tele-vel`. Arrastar: pointerdown com 300 ms segurando ativa o arraste (pointer capture), solta guarda `{x,y}` em `%` da tela em `cs-bloco-pos`; posição inicial no alto; sempre limitada à tela.
- [ ] **Step 1: Failing tests:** mostra "Cenário 1 · Gancho · G3 de 15", fala e ação, não a headline; botões chamam `aoIr` com o valor certo; trocar para teleprompter chama `aoModo("tele")`; teleprompter não rola com `rodando=false` e rola com `true` (rAF falso); velocidade "+" grava 50 em `cs-tele-vel`; arraste após segurar 300 ms grava a posição (pointer events falsos), toque curto não arrasta; posição inválida guardada cai no padrão.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** commit `feat(07c2): bloco do roteiro arrastável com teleprompter`.

### Task 9: Tela `GravarPeloApp` e folha do take

**Files:** Create `app/src/app/app/sessao/_componentes/gravar/GravarPeloApp.tsx`, `FolhaTake.tsx`, `gravar.test.tsx`

**Interfaces:**
- Consumes: Tasks 2–8; `abrirCamera`/`pararTudo`/`lerAmbiente` (07c0); `despachar` do 07c1 (`feito`, `terminei`); `guarda`, `filaDosTakes`, `registrarTake`, `descartar`, `envios.pausar/retomar`, `marcarBoaNoServidor`.
- Produces: `GravarPeloApp({ sessao, podeEditar, despachar, deps? })` com `deps` injetável `{ camera, guarda, registro, envios, agora }` para testes. `FolhaTake({ take, tentativas, aoBoa, aoGuardar, aoDescartar, aoFechar })`.

Comportamento (spec §2/§5): ao montar → aviso de espaço (< 2000 MB), aviso do Safari não instalado, Wake Lock, câmera; começa em `primeiroNaoFeito`; gravar → `envios.pausar()`, `guarda.abrir`, `gravarTake`; parar → `fechar` com medidas → `registrarTake` → `envios.retomar()` + `filaDosTakes` → abre a folha. Folha: "Essa é a boa" → `guarda.marcar` + `marcarBoaNoServidor` (se registrado) + `despachar({ t: "feito", k, v: true })`; "Guardar e gravar de novo" fecha a folha; "Descartar" → `descartar`. Apertar gravar com a folha aberta = guardar. Botão "tentativas" reabre a folha do take atual. Indicador `↑ enviando N` pela `envios.lista`. "Terminei" → `despachar({ t: "terminei" })`. Sair da tela: gravando → `parar` vira incompleta guardada; câmera e Wake Lock liberados.
- [ ] **Step 1: Failing tests** (deps falsos): gravar→parar abre a folha "Gancho G3 · tentativa 1" e chamou `pausar` e depois `retomar`; "Essa é a boa" despacha `feito` com `v: true` e chama `marcarBoaNoServidor`; gravar de novo com a folha aberta guarda e começa a tentativa 2; "Descartar" chama `descartar`; "Próximo" muda o cabeçalho; câmera negada mostra o aviso e "Usar o jeito de sempre"; desmontar durante a gravação chama `parar` (incompleta) e `pararTudo`; aviso de espaço com `livreMB: 900`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** commit `feat(07c2): tela de gravação pelo app`.

### Task 10: Ligação na sessão

**Files:** Modify `app/src/app/app/sessao/_componentes/ComoGravar.tsx`, `Preparacao.tsx`, `EnvioBruto.tsx`, testes `gravacao.test.tsx`, `envio.test.tsx`

**Interfaces:**
- Consumes: `jeitosDeGravar`/`aoVivo` (07c0+Task 1), `GravarPeloApp` (Task 9), `filaDosTakes`, `guarda.listar` (Tasks 5/7).
- Produces: `ComoGravar` recebe `jeitos: Jeito[]` e `aoGravar(jeito: 1 | 3)`; "Gravar pelo app" (jeito 1) primeiro, "Vendo o roteiro em outra tela" sempre. Jeito escolhido guardado em `sessionStorage["cs-jeito:<sessaoId>"]`; em `gravando`, `Preparacao` mostra `GravarPeloApp` se o jeito deste aparelho é 1, senão `RoteiroGravacao` (com um link "Gravar pelo app" quando o jeito 1 estiver disponível). Ao abrir a sessão em `gravando` ou `bruto`, `filaDosTakes(sessaoId)` recupera o que ficou no aparelho. `EnvioBruto` lista também os guardados no aparelho ainda não enviados ("no aparelho, subindo…").
- [ ] **Step 1: Failing tests:** `ComoGravar` com `[{jeito:1},{jeito:3}]` mostra as duas e chama `aoGravar(1)`; só `[{jeito:3}]` mostra uma; `Preparacao` em `gravando` com jeito 1 guardado renderiza a tela de câmera (mock) e sem ele o roteiro; abrir sessão `gravando` chama `filaDosTakes`; `EnvioBruto` mostra um guardado local com o nome do take.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npx vitest run src/app/app/sessao` PASS. **Step 5:** commit `feat(07c2): escolher gravar pelo app na sessão`.

### Task 11: Fechamento

**Files:** Modify `docs/architecture.md`; ledger `.superpowers/sdd/2026-12-02-07c2-camera-no-app/progress.md`

- [ ] **Step 1:** `bash ~/dbtest.sh` (✓), `npx vitest run` (verde), `npx tsc --noEmit -p .`, `npx eslint src` (0 erros), `timeout 175 npm run build`, `npm run -s check:bundle`.
- [ ] **Step 2:** commit `docs(07c2): gravar pelo app`.
- [ ] **Step 3:** revisão final (opus) e uma rodada de correções; depois o Victor faz push + `db push --remote` (staging) e conferimos: no navegador embutido o caminho sem câmera, a escolha dos jeitos e o roteiro; a câmera real fica para o iPhone (bateria final).
