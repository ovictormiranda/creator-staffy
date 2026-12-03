# Teste do aparelho (07c0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mais → "Testar meu aparelho" mede câmera frontal, gravação e janela flutuante do aparelho, salva o resultado, e o operador vê os testes da creator em uso; as regras viram a peça que o 07c2/07c3 usam.

**Architecture:** Tabela `testes_aparelho` com RLS (insere a própria pessoa; lê a própria ou o operador da creator). Biblioteca `lib/aparelho/` dividida em puro (`capacidades.ts`, `tipos.ts`), navegador (`medir.ts`) e servidor (`rotas.ts`, `deps.ts`, `consultas.ts`). Tela cliente em `/app/mais/aparelho` com três passos; seção do operador em Mais.

**Tech Stack:** Next.js 16 (cacheComponents), React 19, Supabase (RLS), Zod 4, Vitest + Testing Library, testes SQL no embedded Postgres (`~/dbtest.sh`).

**Spec:** `docs/superpowers/specs/2026-12-02-07c0-teste-aparelho-design.md`

## Global Constraints

- Rota no padrão `POST /api/<área>/<ação>` com `lerPedidoJson` (origem, JSON, Zod) e deps injetáveis; `LIMITE_CORPO` 16 KB.
- `Permissions-Policy` só em `/app` e `/app/:path*` passa a `camera=(self), microphone=(self), geolocation=()`; a regra geral continua `camera=(), microphone=(), geolocation=()`.
- Câmera pedida com `facingMode: "user"`, ideal 3840×2160 a 60 qps, com recuo automático (constraints `ideal`, sem `min`/`exact`).
- Formato preferido, na ordem: `video/mp4;codecs=avc1.640028,mp4a.40.2`, `video/mp4`, `video/webm;codecs=h264,opus`, `video/webm`.
- Amostra de 10 s com som; não sobe para a nuvem.
- Identificador do aparelho: `localStorage["cs-aparelho"]`, `crypto.randomUUID()` criado no primeiro teste.
- Respostas do passo 3: janela `ficou | sumiu | nem_apareceu`; número `sim | parou | nao_reparei`.
- `jeitosDeGravar`: 3 sempre; 1 se ao vivo câmera + gravador com formato; 2 se ao vivo janela flutuante e o último teste deste aparelho não é `sumiu` nem `nem_apareceu` (sem teste: aparece com `aviso: "nao_testado"`).
- Toda faixa de câmera/microfone parada ao terminar o passo e ao sair da tela.
- Textos em português do Brasil.

## Review Focus

1. Permissão de câmera negada ou sem câmera (`NotAllowedError`/`NotFoundError`): o passo 1 e 2 viram "não suportado/negado" e o passo 3 ainda roda — teste em Task 3 e Task 6.
2. Pessoa sai da tela no meio da gravação da amostra: faixas param (cleanup no unmount) — teste em Task 6.
3. Safari sem `getCapabilities` ou sem `pictureInPictureEnabled` mas com `webkitSupportsPresentationMode`: detecção cai no caminho webkit — teste em Task 3.
4. Resultado com campos estranhos ou enorme (user agent de 5 KB): 400 / truncado — teste em Task 4.
5. `localStorage` indisponível (modo privado antigo): identificador vira um UUID só da sessão, teste não quebra — teste em Task 2.

---

### Task 1: Banco — `testes_aparelho`

**Files:**
- Create: `supabase/migrations/20261205000100_testes_aparelho.sql`
- Create: `supabase/tests/100_aparelho.test.sql`
- Modify: `app/src/lib/supabase/database.types.ts` (tabela `testes_aparelho`)

**Interfaces:**
- Produces: tabela `public.testes_aparelho(id uuid pk default gen_random_uuid(), creator_id uuid not null → creators, user_id uuid not null default auth.uid() → auth.users on delete cascade, aparelho_id text not null check length ≤ 64, aparelho text not null check length ≤ 120, resultado jsonb not null, criado_em timestamptz not null default now())`, índice `(creator_id, criado_em desc)`.

- [ ] **Step 1: Write the failing test** `100_aparelho.test.sql`, no estilo do `90_gravacao.test.sql` (DO block, `testes.como`, `testes.falha`), com dona, operador, mentora e alguém de fora:
  - dona insere o próprio teste → ok; insere com `user_id` de outra pessoa → falha; insere numa creator de que não é membro → falha.
  - mentora insere o próprio teste → ok (testar o aparelho não altera a creator).
  - dona lê só os próprios (vê 1, não vê o da mentora); operador lê todos da creator (2); fora lê 0.
  - update e delete pelo `authenticated` → falha.
- [ ] **Step 2:** `bash ~/dbtest.sh` → `✗ 100_aparelho.test.sql` (tabela não existe).
- [ ] **Step 3: Migração** com a tabela, RLS ligada, `GRANT SELECT, INSERT` para `authenticated` (sem UPDATE/DELETE), política de insert `user_id = (SELECT auth.uid()) AND creator_id IN (membros da pessoa)`, política de select `user_id = (SELECT auth.uid()) OR é operador da creator` (reusar a função de papel que as migrações anteriores já usam).
- [ ] **Step 4:** `bash ~/dbtest.sh` → tudo ✓.
- [ ] **Step 5:** tipos em `database.types.ts`; `npx tsc --noEmit -p app` limpo; commit `feat(07c0): tabela testes_aparelho`.

### Task 2: Regras puras — `tipos.ts` e `capacidades.ts`

**Files:**
- Create: `app/src/lib/aparelho/tipos.ts`, `app/src/lib/aparelho/capacidades.ts`
- Test: `app/src/lib/aparelho/capacidades.test.ts`

**Interfaces:**
- Produces (`tipos.ts`):
  ```ts
  export type Estado = "ok" | "nao_suportado" | "negado" | "erro";
  export interface Camera { estado: Estado; largura?: number; altura?: number; qps?: number; maxLargura?: number; maxAltura?: number; maxQps?: number; erro?: string }
  export interface Gravacao { estado: Estado; formato?: string; largura?: number; altura?: number; duracaoS?: number; bytes?: number; mbps?: number; erro?: string }
  export interface Janela { estado: Estado; abriu: boolean; abertaAoVoltar: boolean | null; foraS: number | null; botoes: string[]; resposta: "ficou" | "sumiu" | "nem_apareceu" | null; numero: "sim" | "parou" | "nao_reparei" | null; erro?: string }
  export interface Ambiente { ua: string; standalone: boolean; telaL: number; telaA: number; livreMB: number | null; wakeLock: boolean }
  export interface Resultado { versao: 1; camera: Camera; gravacao: Gravacao; janela: Janela; ambiente: Ambiente }
  export interface AoVivo { camera: boolean; gravador: boolean; janela: boolean }
  export type Jeito = { jeito: 1 | 2 | 3; aviso?: "nao_testado" };
  ```
- Produces (`capacidades.ts`):
  - `FORMATOS: readonly string[]` (ordem do Global Constraints)
  - `restricoesDaCamera(): MediaStreamConstraints`
  - `escolherFormato(aceita: (tipo: string) => boolean): string | null`
  - `rotuloDoAparelho(ua: string, standalone: boolean): string` (ex. `"iPhone · iOS 18.2 · Safari"`, `"iPhone · iOS 18.2 · app instalado"`, `"Android 15 · Chrome"`, `"Mac · Safari"`; desconhecido → `"Aparelho"`; ≤ 120 chars)
  - `idDoAparelho(armazem: Pick<Storage, "getItem" | "setItem"> | null, novo: () => string): string`
  - `resumo(r: Resultado): string[]` (selos)
  - `jeitosDeGravar(aoVivo: AoVivo, salvo: Resultado | null): Jeito[]`

- [ ] **Step 1: Write the failing tests:**
  ```ts
  expect(escolherFormato((t) => t === "video/mp4")).toBe("video/mp4");
  expect(escolherFormato(() => false)).toBeNull();
  expect(restricoesDaCamera()).toMatchObject({ audio: true, video: { facingMode: "user", width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: { ideal: 60 } } });
  expect(rotuloDoAparelho(UA_IPHONE_18_2_SAFARI, false)).toBe("iPhone · iOS 18.2 · Safari");
  expect(rotuloDoAparelho(UA_IPHONE_18_2_SAFARI, true)).toBe("iPhone · iOS 18.2 · app instalado");
  expect(rotuloDoAparelho("x".repeat(5000), false)).toBe("Aparelho");
  // id: reaproveita o guardado; cria e guarda; armazém que lança → novo id sem quebrar
  expect(idDoAparelho(fakeCom("abc"), () => "novo")).toBe("abc");
  expect(idDoAparelho(lancaSempre, () => "novo")).toBe("novo");
  expect(resumo(RES_OK)).toEqual(["câmera 1080p60", "grava MP4", "janela ficou", "número continuou"]);
  expect(resumo(RES_NEGADO)).toContain("câmera negada");
  expect(jeitosDeGravar({ camera: true, gravador: true, janela: true }, null)).toEqual([{ jeito: 1 }, { jeito: 2, aviso: "nao_testado" }, { jeito: 3 }]);
  expect(jeitosDeGravar({ camera: true, gravador: true, janela: true }, { ...RES_OK, janela: { ...RES_OK.janela, resposta: "sumiu" } })).toEqual([{ jeito: 1 }, { jeito: 3 }]);
  expect(jeitosDeGravar({ camera: false, gravador: false, janela: false }, RES_OK)).toEqual([{ jeito: 3 }]);
  ```
  Selo de câmera: altura menor lado (`Math.min(l,a)`) + `p` + qps arredondado (`1080p60`, `720p30`).
- [ ] **Step 2:** `npx vitest run src/lib/aparelho/capacidades.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** PASS. **Step 5:** commit `feat(07c0): regras do teste do aparelho`.

### Task 3: Medições no navegador — `medir.ts`

**Files:**
- Create: `app/src/lib/aparelho/medir.ts`
- Test: `app/src/lib/aparelho/medir.test.ts`

**Interfaces:**
- Consumes: `restricoesDaCamera`, `escolherFormato`, tipos da Task 2.
- Produces:
  - `abrirCamera(md?: MediaDevices): Promise<{ camera: Camera; stream: MediaStream | null }>` — `getSettings` (+ `getCapabilities` se existir); `NotAllowedError` → `negado`; `NotFoundError`/sem `mediaDevices` → `nao_suportado`.
  - `gravarAmostra(stream: MediaStream, ms?: number, Rec?: typeof MediaRecorder): Promise<{ gravacao: Gravacao; blob: Blob | null }>` — padrão 10000 ms, `videoBitsPerSecond: 12_000_000`; sem `MediaRecorder`/formato → `nao_suportado`. `largura/altura/duracaoS` vêm de `medirArquivo`.
  - `medirArquivo(blob: Blob): Promise<{ largura: number; altura: number; duracaoS: number }>` (vídeo oculto, `loadedmetadata`; duração `Infinity` → usa a duração gravada).
  - `pararTudo(stream: MediaStream | null): void`
  - `suportaJanela(doc?: Document, video?: HTMLVideoElement): boolean` — `document.pictureInPictureEnabled` **ou** `video.webkitSupportsPresentationMode?.("picture-in-picture")`.
  - `abrirJanela(desenhar: (ctx: CanvasRenderingContext2D, t: number) => void): Promise<JanelaAberta>` onde `JanelaAberta = { fechar(): void; aberta(): boolean; botoes(): string[] }` — canvas 960×540, `captureStream(10)`, `<video muted playsinline>` invisível mas no DOM, `requestPictureInPicture()` ou `webkitSetPresentationMode("picture-in-picture")`; registra handlers de Media Session para `nexttrack, previoustrack, seekforward, seekbackward, play, pause` anotando cada nome recebido.
  - `aoVivo(): AoVivo` (checagem sem pedir permissão: existe `getUserMedia`, `MediaRecorder` com algum formato, `suportaJanela()`).
  - `lerAmbiente(): Promise<Ambiente>` — `navigator.userAgent` (cortado em 300), standalone por `matchMedia("(display-mode: standalone)")` ou `navigator.standalone`, `screen.width/height`, `navigator.storage?.estimate()` → `(quota-usage)/1e6` arredondado ou `null`, `"wakeLock" in navigator`.

- [ ] **Step 1: Write the failing tests** com fakes (stream com `getTracks()` de `{ stop: vi.fn(), getSettings, getCapabilities? }`, `MediaRecorder` falso que emite um `Blob` no `stop`):
  - `abrirCamera` ok devolve `{ estado: "ok", largura: 1920, altura: 1080, qps: 60, maxLargura: 3840 }`; sem `getCapabilities` → sem `max*` e sem erro; `NotAllowedError` → `negado` e `stream: null`; sem `navigator.mediaDevices` → `nao_suportado`.
  - `gravarAmostra` com `vi.useFakeTimers()` para 10 s → `estado: "ok"`, `formato: "video/mp4"`, `mbps` = bytes×8/duração/1e6 arredondado a 1 casa; `MediaRecorder` ausente → `nao_suportado`.
  - `pararTudo` chama `stop` em toda faixa; `pararTudo(null)` não lança.
  - `lerAmbiente` sem `navigator.storage` → `livreMB: null`; com `navigator.standalone === true` → `standalone: true`.
  - `suportaJanela`: só `pictureInPictureEnabled` → true; só `webkitSupportsPresentationMode` → true; nenhum → false.
  - `abrirJanela`: handler `nexttrack` disparado → `botoes()` contém `"nexttrack"`; `fechar()` sai do PiP e para o stream do canvas.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** commit `feat(07c0): medições do aparelho no navegador`.

### Task 4: Rota `POST /api/aparelho/salvar`

**Files:**
- Create: `app/src/lib/aparelho/rotas.ts`, `app/src/lib/aparelho/deps.ts`, `app/src/app/api/aparelho/[acao]/route.ts`
- Test: `app/src/lib/aparelho/rotas.test.ts`

**Interfaces:**
- Consumes: `Resultado` (Task 2), `lerPedidoJson`, `json`.
- Produces: `type AcaoAparelho = "salvar"`, `ACOES_APARELHO`, `interface DepsAparelho { usuario(): Promise<{id:string}|null>; creatorAtual(): Promise<{id:string; papel:string}|null>; salvar(t: { creatorId: string; aparelhoId: string; aparelho: string; resultado: Resultado }): Promise<string>; log: { info(o: object): void } }`, `tratarAparelho(acao, req, deps): Promise<Response>`, `depsAparelhoReais(): DepsAparelho`. Corpo: `{ aparelhoId: string(1..64), resultado: Resultado }`; o servidor calcula `aparelho = rotuloDoAparelho(resultado.ambiente.ua, resultado.ambiente.standalone)`. Esquema Zod estrito (`z.strictObject`), números finitos ≥ 0, `ua` ≤ 300, `botoes` ≤ 10 itens de ≤ 20 chars, `erro` ≤ 200.
- [ ] **Step 1: Write the failing tests:** 200 `{ id }` com deps chamadas com o rótulo calculado; mentora também salva (200); sem login 401; sem creator 404; campo extra → 400; `ua` de 5000 chars → 400; `origin` diferente → 403; corpo > 16 KB → 413; `acao` desconhecida na rota → 404.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (`deps.salvar` faz insert com o cliente da pessoa; `log.info({ evento: "aparelho_testado" })`). **Step 4:** PASS. **Step 5:** commit `feat(07c0): rota para salvar o teste do aparelho`.

### Task 5: Câmera e microfone liberados em `/app`

**Files:**
- Modify: `app/src/lib/cabecalhos.ts`, `app/src/lib/cabecalhos.test.ts`

- [ ] **Step 1: Failing test:** para `/app` e `/app/:path*`, `valores(fonte)` igual a `{ "X-Robots-Tag": "noindex", "Permissions-Policy": "camera=(self), microphone=(self), geolocation=()" }`; `/design-system*` continua só noindex; regra geral inalterada; as regras de `/app` vêm depois da geral.
- [ ] **Step 2:** FAIL. **Step 3:** separar `/app` de `/design-system` no `map`. **Step 4:** PASS. **Step 5:** commit `feat(07c0): câmera e microfone só dentro do app`.

### Task 6: Tela "Testar meu aparelho"

**Files:**
- Create: `app/src/app/app/mais/aparelho/page.tsx`, `app/src/app/app/mais/aparelho/_componentes/TesteAparelho.tsx`, `app/src/app/app/mais/aparelho/aparelho.css`
- Modify: `app/src/app/app/mais/page.tsx` (card com link "Testar meu aparelho")
- Test: `app/src/app/app/mais/aparelho/_componentes/aparelho.test.tsx`

**Interfaces:**
- Consumes: Task 2 (`idDoAparelho`, `resumo`, tipos), Task 3 (todas), rota da Task 4.
- Produces: `TesteAparelho({ medir?: typeof import("@/lib/aparelho/medir") })` (injeção para testes).

Fluxo (textos do spec §5): passo 1 "Testar a câmera" → prévia espelhada + linha de resultado; passo 2 "Gravar 10 s" (só se câmera ok; senão "não deu para testar") com contagem, depois `<video controls>` da amostra (URL revogada ao sair) e a linha de números; faixas param ao fim do passo 2; passo 3 "Abrir a janelinha" (desenho: "Cenário 1 · Gancho 1", texto de exemplo, contador de segundos) com a instrução "toque numa seta da janelinha, abra o app Câmera, grave 10 s e volte aqui"; ao voltar (`visibilitychange` → visible) mede `abertaAoVoltar` e `foraS` e mostra as duas perguntas; "Enviar resultado" habilitado quando os três passos têm estado; depois de enviar, "Resultado enviado" + selos do `resumo`. Cada passo: esperando, rodando, ok, não suportado, negado, erro; um passo que falha não bloqueia o seguinte (o 2 vira "não deu para testar" se o 1 falhou).

- [ ] **Step 1: Failing tests** (com `medir` falso):
  - fluxo feliz: clica passo 1 → "1920×1080 a 60 qps"; passo 2 → "MP4"; passo 3 → abre, simula saída/volta, responde "Ficou" e "Sim"; enviar → `fetch("/api/aparelho/salvar")` com `aparelhoId` e `resultado.janela.resposta === "ficou"`; mostra "Resultado enviado".
  - câmera negada → passo 1 mostra "Você não liberou a câmera" com dica de Ajustes; passo 2 "não deu para testar"; passo 3 continua disponível e o envio funciona.
  - desmontar durante o passo 2 → `pararTudo` chamado.
  - janela não suportada → passo 3 "Este aparelho não abre a janelinha" e `resposta` = `nem_apareceu` automático.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (página server só com `exigirUsuario` + Suspense e o componente cliente; link em Mais num `Card` "Testar meu aparelho" com uma linha de explicação). **Step 4:** PASS. **Step 5:** commit `feat(07c0): tela do teste do aparelho`.

### Task 7: "Testes dos aparelhos" para o operador

**Files:**
- Create: `app/src/lib/aparelho/consultas.ts`, `app/src/app/app/mais/_componentes/TestesDosAparelhos.tsx`
- Modify: `app/src/app/app/mais/page.tsx`
- Test: `app/src/app/app/mais/_componentes/mais.test.tsx` (novo bloco)

**Interfaces:**
- Produces: `interface TesteListado { pessoa: string; aparelho: string; aparelhoId: string; criadoEm: string; selos: string[]; resultado: Resultado }`, `testesDaCreator(creatorId: string): Promise<TesteListado[]>` (server-only, cliente da pessoa — o RLS garante; mais recente por `user_id + aparelho_id`; `pessoa` = nome/e-mail do membro como `fila.ts` já resolve), `TestesDosAparelhos({ testes }: { testes: TesteListado[] })`.
- [ ] **Step 1: Failing test:** com 2 testes do mesmo aparelho e 1 de outro, a lista mostra 2 linhas (o mais recente), com pessoa, aparelho, data `dd/mm hh:mm` e selos; tocar abre o detalhe (camera/gravação/janela/ambiente legíveis); lista vazia → "Ninguém testou o aparelho ainda."; seção só aparece para operador.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS. **Step 5:** commit `feat(07c0): operador vê os testes dos aparelhos`.

### Task 8: Fechamento

**Files:**
- Modify: `docs/architecture.md` (parágrafo do teste do aparelho e da liberação da câmera em `/app`), `.superpowers/sdd/2026-12-02-07c0-teste-aparelho/progress.md` (ledger)

- [ ] **Step 1:** `bash ~/dbtest.sh` (tudo ✓), `npx vitest run` (tudo verde), `npx tsc --noEmit -p .`, `npx eslint src`, `timeout 175 npm run build` (ok).
- [ ] **Step 2:** commit `docs(07c0): teste do aparelho`; Victor faz `git push` e `npx supabase db push --remote` (staging).
- [ ] **Step 3:** conferência no preview (navegador embutido, 390/834/1280): passos 1 e 2 com a câmera do Mac (se a permissão do navegador embutido não permitir câmera, registrar e conferir o caminho "negado"), abrir a janelinha, enviar, ver em Mais → Testes dos aparelhos.
