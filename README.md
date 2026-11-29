# Creator Staffy

O estúdio da creator de TikTok Shop: roteiro com dados, teleprompter, envio do bruto pelo celular, multiplicação automática (uma gravação vira dezenas de vídeos) e revisão. Primeira usuária: Vanessa.

## Como rodar

```bash
make check                      # tudo: app (lint, tipos, testes, build, vazamento) + worker (pytest, ruff)
cd app && npm run dev           # app em http://localhost:3000
cd worker && uv run staffy-worker check-config
```

Preparar o Mac pela primeira vez: [`docs/onboarding.md`](docs/onboarding.md).

## Pastas

| Pasta | O quê |
|---|---|
| `app/` | Next.js (site público, app em `/app`, rotas `/api`) |
| `worker/` | Python + ffmpeg: o pipeline de multiplicação |
| `supabase/` | migrações SQL e seeds (a partir do plano 03) |
| `docs/` | arquitetura, design, qualidade, setup; `docs/superpowers/` tem o spec e os planos |
| `_secrets/`, `dados/` | fora do git: chaves locais e backups |

Produto: [`PRODUCT.md`](PRODUCT.md). Regras para agentes: [`AGENTS.md`](AGENTS.md).
