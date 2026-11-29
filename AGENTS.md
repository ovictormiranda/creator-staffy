# Instruções para agentes

## Comandos
- Tudo: `make check`
- App (`app/`): `npm run dev`, `npm run check` (lint + tipos + testes), `npm run build`, `npm run check:bundle`
- Worker (`worker/`): `uv run pytest`, `uv run ruff check .`, `uv run ruff format .`, `uv run staffy-worker check-config`
- O Next.js deste projeto é a versão 16: leia `app/AGENTS.md` antes de escrever código do app.

## Regras invioláveis
- Segredos só em variáveis de ambiente (Vercel, Modal) ou em `_secrets/credentials.env`. Nunca no front, no git ou no chat. Nada de segredo com prefixo `NEXT_PUBLIC_`.
- Nunca usar a conta TikTok da Vanessa para curadoria ou coleta.
- Backup completo antes de qualquer migração. O protótipo antigo fica no ar até ela validar.
- A pasta `../creatoros` é só referência: ler, nunca escrever.
- Parar para aprovação do Victor nas ações da tabela do roteiro (`docs/superpowers/plans/2026-11-29-00-roteiro-fase1.md`): criar contas, deploy, migração em prod, cobrança, desligar o Mac.
- Exclusão sempre lógica (`deleted_at`), com confirmação na interface.

## Processo
Brainstorming → spec → plano → TDD → 5 revisões (correção, arquitetura, segurança e dados, testes, diff final) → `main`. Spec e planos em `docs/superpowers/`.

## Código
- Arquivos de até 350 linhas. Sem `console.*` no app: usar `@/lib/logger`.
- Variáveis de ambiente só por `@/lib/env.server` (servidor) e `@/lib/env.public`.
- Toda tela usa `@/design-system` e segue `DESIGN.md`; cor, espaço, raio e sombra só por token (nunca hex). Textos em pt-BR.
- Commits pequenos, em pt-BR, formato `tipo: descrição`.

## Segredos no código
- `serverEnv()` só dentro de route handlers, server actions ou depois de `await connection()`; nunca no topo de um módulo nem em componente pré-renderado (com `cacheComponents`, isso roda no build e o valor iria para o HTML).
- Nunca passar um valor de `serverEnv()` como prop para Client Component.
- Logs: `childLogger`/`childOf` em vez de `logger.child` (o Pino não redige os campos fixos do filho).
- Exceção à regra de variáveis: `VERCEL_GIT_COMMIT_SHA` (variável do sistema do Vercel) é lida direto na rota de saúde.
