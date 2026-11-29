# Plano 01: base do projeto — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar o repositório `creatorstaffy` com a base Next.js (prompt 11 do vibe-coding-toolkit, adaptado), o esqueleto do worker Python, os 9 documentos do projeto e o CI, tudo verificável sem nenhuma credencial.

**Architecture:** Monorepo simples sem ferramenta de workspace: `app/` (Next.js, npm), `worker/` (Python, uv), `supabase/` (vazio por enquanto, só `.gitkeep`), `docs/`. Cada parte tem seus próprios scripts de verificação; um `Makefile` na raiz chama os dois. Variáveis de ambiente validadas com Zod só quando usadas (build e testes rodam sem elas).

**Tech Stack:** Next.js 16 (App Router, TypeScript, Tailwind 4, ESLint flat config, `src/`, alias `@/*`), React 19, Vitest + Testing Library + jsdom, Zod, Pino, `server-only`, clsx + tailwind-merge; Python 3.12 via uv, pytest, ruff; GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-11-29-creator-staffy-fase1-design.md` (seções 3, 5, 11, 15). Roteiro: `docs/superpowers/plans/2026-11-29-00-roteiro-fase1.md`.

## Global Constraints

- Raiz do repositório: `~/Documents/personal data/personal-projects/creatorstaffy` (na VM: `$HOME/mnt/creatorstaffy`). Nunca escrever na pasta `creatoros`.
- Segredos nunca no git nem no front: `_secrets/` e `dados/` ficam fora do git; só nomes de variáveis em `.env.example`.
- Variáveis públicas só com prefixo `NEXT_PUBLIC_`; nenhum segredo com esse prefixo.
- `npm run check` e `npm run build` não podem precisar de credenciais nem de rede para banco.
- Gerenciador de pacotes do app: npm (pnpm não está instalado). Fixar versões exatas (`save-exact=true` no `.npmrc`).
- Limite de 350 linhas por arquivo de código (regra do prompt 11).
- Sem `console.*` no código do app: usar o logger.
- Textos da interface em pt-BR, sentence case, sem emoji, sem exclamação (README do design system).
- Commits pequenos, mensagem em pt-BR no formato `tipo: descrição`, com as linhas de atribuição do Claude.
- Nenhum push nesta etapa: o remoto do GitHub só é ligado depois da aprovação do Victor (Task 8).

## Review Focus

1. Build sem nenhuma variável de ambiente definida → deve passar (o app só falha ao usar a variável, em tempo de requisição). Teste na Task 3.
2. Valor de segredo vazando para o bundle do cliente → nunca. Teste de sentinela na Task 3.
3. Arquivo `_secrets/credentials.env` ou algo em `dados/` adicionado por engano ao git → ignorado. Verificação na Task 1.
4. Log com chave/segredo no objeto → aparece como `[redacted]`. Teste na Task 4.
5. Worker iniciado sem configuração → mensagem clara com o nome da variável que falta, sem traceback cru. Teste na Task 6.

---

### Task 1: Repositório, pastas e git

**Files:**
- Create: `.gitignore`, `.editorconfig`, `Makefile`, `supabase/.gitkeep`, `_secrets/README.md` (fora do git, explica o que vai em `credentials.env`), `dados/README.md` (fora do git)

**Interfaces:**
- Produces: alvos do `Makefile`: `make check` (roda `app` e `worker`), `make app-check`, `make worker-check`.

- [ ] **Step 1: Pedir permissão de exclusão só para a pasta `creatorstaffy`** (necessária para o git funcionar na VM). Motivo para o Victor: "o git apaga os próprios arquivos de trava".
- [ ] **Step 2: `git init -b main`** na raiz e configurar `user.name`/`user.email` locais com os dados que o Victor usa no GitHub (perguntar se não souber).
- [ ] **Step 3: Escrever o `.gitignore`** cobrindo: `_secrets/`, `dados/`, `.env*` exceto `.env.example`, `node_modules/`, `.next/`, `.vercel/`, `__pycache__/`, `.venv/`, `.pytest_cache/`, `.ruff_cache/`, `.DS_Store`, `coverage/`.
- [ ] **Step 4: Verificar**

Run: `touch _secrets/credentials.env dados/x.json && git check-ignore -v _secrets/credentials.env dados/x.json && git status --porcelain`
Expected: as duas linhas aparecem como ignoradas; `git status` não lista nada de `_secrets/` nem `dados/`.

- [ ] **Step 5: Commit** (`chore: estrutura inicial do repositório`), incluindo `docs/superpowers/` que já existe.

### Task 2: Base Next.js em `app/`

**Files:**
- Create: `app/` (via `npx create-next-app@16 app --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --no-turbopack` — conferir as flags no `--help` da versão instalada), `app/.npmrc`, `app/vitest.config.mts`, `app/vitest.setup.ts`, `app/src/lib/cn.ts`, `app/src/lib/cn.test.ts`
- Modify: `app/package.json` (scripts), `app/eslint.config.mjs`

**Interfaces:**
- Produces: `cn(...classes: ClassValue[]): string` em `@/lib/cn`; scripts `lint`, `typecheck`, `test`, `test:watch`, `build`, `check` (`check` = lint + typecheck + test, sem build).

- [ ] **Step 1: Gerar o app** com o comando acima; instalar `zod pino server-only clsx tailwind-merge` e, como dev, `vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event vite-tsconfig-paths`. Versões exatas.
- [ ] **Step 2: Escrever o teste que falha** em `src/lib/cn.test.ts`:

```ts
import { cn } from "@/lib/cn";
it("junta classes e resolve conflito do Tailwind", () => {
  expect(cn("px-2", false && "hidden", "px-4")).toBe("px-4");
});
```

- [ ] **Step 3: Rodar** `npm test -- --run src/lib/cn.test.ts` → FAIL (módulo não existe).
- [ ] **Step 4: Implementar `cn`** com `twMerge(clsx(...))`.
- [ ] **Step 5: Regras de lint** no `eslint.config.mjs`: `max-lines: ["error", {max: 350, skipBlankLines: true, skipComments: true}]` e `no-console: "error"` para `src/**`.
- [ ] **Step 6: Verificar** `npm run check && npm run build` → tudo verde.
- [ ] **Step 7: Commit** (`feat(app): base Next.js com Vitest e regras de lint`).

### Task 3: Variáveis de ambiente validadas

**Files:**
- Create: `app/src/lib/env.server.ts`, `app/src/lib/env.public.ts`, `app/src/lib/env.test.ts`, `app/.env.example`, `app/scripts/check-bundle-secrets.mjs`
- Modify: `app/package.json` (script `check:bundle`)

**Interfaces:**
- Produces:
  - `serverEnv(): ServerEnv` (importa `server-only`; valida na primeira chamada e guarda o resultado) com `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `RESEND_API_KEY`, `OPERADOR_EMAIL`.
  - `publicEnv(): PublicEnv` com `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`.
  - Ambas lançam `EnvError` com a lista dos nomes que faltam (nunca os valores).

- [ ] **Step 1: Testes que falham** em `env.test.ts`:
  - `serverEnv()` sem variáveis lança `EnvError` cuja mensagem contém `ANTHROPIC_API_KEY` e não contém nenhum valor.
  - com todas definidas, devolve o objeto tipado.
  - `publicEnv()` não expõe nenhuma chave de `ServerEnv` (`Object.keys` sem interseção).
  - `NEXT_PUBLIC_SUPABASE_URL` inválida (não URL) → `EnvError`.
- [ ] **Step 2: Rodar** → FAIL.
- [ ] **Step 3: Implementar** com `z.object(...).safeParse(process.env)`; `env.server.ts` começa com `import "server-only"` (no Vitest, mapear `server-only` para um módulo vazio no `vitest.config.mts`).
- [ ] **Step 4: Rodar** → PASS.
- [ ] **Step 5: Teste de sentinela do bundle:** `check-bundle-secrets.mjs` faz o build com `SUPABASE_SERVICE_ROLE_KEY=sentinela-nao-vazar-123` (e igual para as outras chaves do servidor), depois procura essas strings em `.next/static/**`. Sai com erro se achar. Script `check:bundle`.
- [ ] **Step 6: Rodar** `npm run build` com o ambiente vazio → PASS; `npm run check:bundle` → PASS.
- [ ] **Step 7: Escrever `.env.example`** só com os nomes, um comentário por linha dizendo onde o valor vive (Vercel ou `_secrets/credentials.env`).
- [ ] **Step 8: Commit** (`feat(app): variáveis de ambiente validadas e checagem de vazamento no bundle`).

### Task 4: Logger

**Files:**
- Create: `app/src/lib/logger.ts`, `app/src/lib/logger.test.ts`

**Interfaces:**
- Produces: `logger` (instância Pino, `server-only`) e `childLogger(bindings: Record<string, unknown>)`.

- [ ] **Step 1: Teste que falha:** logando `{ apiKey: "x", authorization: "y", token: "z", nested: { secret: "w" } }` num destino em memória, a saída contém `[redacted]` nos quatro e nenhum dos valores.
- [ ] **Step 2: Rodar** → FAIL.
- [ ] **Step 3: Implementar** com `redact: { paths: [...], censor: "[redacted]" }` cobrindo `*key`, `*Key`, `authorization`, `token`, `*secret*`, `password` em até 2 níveis; nível `info` em produção, `debug` fora dela.
- [ ] **Step 4: Rodar** → PASS.
- [ ] **Step 5: Commit** (`feat(app): logger com redação de segredos`).

### Task 5: Health check do app

**Files:**
- Create: `app/src/app/api/health/route.ts`, `app/src/app/api/health/route.test.ts`

**Interfaces:**
- Produces: `GET /api/health` → `200 {"ok":true,"versao":"<commit curto ou 'dev'>"}`; usado pelo deploy (plano 04) e pelo aviso de saúde (plano 09).

- [ ] **Step 1: Teste que falha:** chamar `GET()` devolve status 200 e JSON com `ok: true` e `versao` string; não lê nenhuma variável secreta.
- [ ] **Step 2: Rodar** → FAIL. **Step 3: Implementar** (versão de `VERCEL_GIT_COMMIT_SHA` cortada em 7, senão `"dev"`). **Step 4: Rodar** → PASS.
- [ ] **Step 5: Commit** (`feat(app): rota de saúde`).

### Task 6: Esqueleto do worker Python

**Files:**
- Create: `worker/pyproject.toml`, `worker/.python-version` (`3.12`), `worker/src/staffy_worker/__init__.py`, `worker/src/staffy_worker/config.py`, `worker/src/staffy_worker/cli.py`, `worker/tests/test_config.py`, `worker/tests/test_cli.py`, `worker/.env.example`

**Interfaces:**
- Produces:
  - `load_config(env: Mapping[str, str] = os.environ) -> WorkerConfig` (dataclass congelada): `supabase_url`, `supabase_service_role_key`, `r2_account_id`, `r2_access_key_id`, `r2_secret_access_key`, `r2_bucket`, `anthropic_api_key`, `whisper_large_dir`, `whisper_small_dir`, `work_dir`.
  - `ConfigError(missing: list[str])`.
  - Comando `staffy-worker` com subcomandos `version` e `check-config` (sai com código 2 e lista os nomes que faltam, sem traceback).

- [ ] **Step 1: `uv init --package`** em `worker/`, Python 3.12, dev: `pytest ruff`. Ruff com `line-length = 100` e regra de no máximo 350 linhas por arquivo verificada por um teste simples em `tests/test_file_size.py` (percorre `src/` e falha acima de 350).
- [ ] **Step 2: Testes que falham:**
  - `test_load_config_lista_tudo_que_falta`: `load_config({})` lança `ConfigError` com `missing` contendo `SUPABASE_URL` e `ANTHROPIC_API_KEY`.
  - `test_load_config_ok`: com todas as variáveis, devolve `WorkerConfig` com `work_dir` como `Path`.
  - `test_check_config_sem_env_sai_com_2`: rodar o CLI com ambiente vazio → código 2, stderr contém `Faltam variáveis: ` e não contém `Traceback`.
  - `test_version`: `staffy-worker version` imprime a versão do pacote.
- [ ] **Step 3: Rodar** `uv run pytest` → FAIL.
- [ ] **Step 4: Implementar** com `argparse`; mensagens em pt-BR.
- [ ] **Step 5: Rodar** `uv run pytest && uv run ruff check . && uv run ruff format --check .` → PASS.
- [ ] **Step 6: Commit** (`feat(worker): esqueleto com configuração validada e CLI`).

### Task 7: Documentos do projeto

**Files:**
- Create: `README.md`, `PRODUCT.md`, `AGENTS.md`, `CLAUDE.md`, `docs/architecture.md`, `docs/design.md`, `docs/onboarding.md`, `docs/quality.md`, `docs/setup.md`

Conteúdo tirado do spec, sem inventar decisões:
- `README.md`: o que é, como rodar (`make check`, `cd app && npm run dev`, `cd worker && uv run staffy-worker check-config`), mapa das pastas.
- `PRODUCT.md`: problema, público, objetivos, não-objetivos, anti-objetivos, critérios de aceite da fase 1 (spec seções 1–2) e o glossário (gancho, módulo, CTA, multiplicação, cenário, curadoria, DNA, arquivar — da pasta `creatoros/contexto-das-sessoes/CreatorOS_resumo-do-projeto.md`).
- `AGENTS.md`: comandos canônicos, regras invioláveis (segredos, conta TikTok dela, backup antes de migrar, nunca escrever em `creatoros`, parar para aprovação nas ações da tabela do roteiro), processo (planejar → TDD → 5 revisões → `main`), onde ficam spec e planos.
- `CLAUDE.md`: uma linha apontando para `AGENTS.md` + regras específicas do Claude (usar o design system; textos pt-BR).
- `docs/architecture.md`: diagrama e decisões da seção 5 do spec, incluindo os dois desvios registrados (sem Drizzle; Vercel no lugar do DigitalOcean).
- `docs/design.md`: aponta para `produto/design-system` (referência) e para o futuro `DESIGN.md` (plano 02).
- `docs/onboarding.md`: preparar o Mac (Node 22, uv, ffmpeg), onde criar `_secrets/credentials.env`, primeiro `make check`.
- `docs/quality.md`: verificações (lint, tipos, testes, build, `check:bundle`, pytest, ruff), as 5 revisões, testes de referência do worker (spec seção 11).
- `docs/setup.md`: versões instaladas (anotar as reais), fontes consultadas, pendências.

- [ ] **Step 1: Escrever os 9 arquivos.**
- [ ] **Step 2: Verificar** que todo caminho citado nos documentos existe (`grep -o` dos caminhos entre crases + `test -e`) e que nenhum documento contém valor de segredo (procurar `sk-`, `eyJ`, `app_secret=`).
- [ ] **Step 3: Commit** (`docs: documentos base do projeto`).

### Task 8: CI e verificação final

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Produces: job `app` (Node 22: `npm ci`, `npm run check`, `npm run build`, `npm run check:bundle`) e job `worker` (uv: `uv sync`, `uv run pytest`, `uv run ruff check .`), disparados em push e pull request para `main`.

- [ ] **Step 1: Escrever o workflow.**
- [ ] **Step 2: Rodar localmente** `make check` → tudo verde, e confirmar que o build rodou sem nenhuma variável de ambiente.
- [ ] **Step 3: Commit** (`ci: verificação do app e do worker`).
- [ ] **Step 4: Parar para aprovação do Victor:** mostrar o resumo, as 5 revisões e pedir que ele crie o repositório **privado** no GitHub (nome sugerido `creatorstaffy`). Só depois: `git remote add origin …` e o primeiro push, que dispara o CI. Confirmar que o CI ficou verde.
