# Setup

## Versões (29/11/2026)
- Node 22.23.5, npm 10.9.9 · Next.js 16.4.6, React 19.3.0, Tailwind 4.3.3, Vitest 5.1.2, Zod 4.6.7, Pino 10.4.0
- Python 3.12.16 (uv 0.13.8), pytest, ruff 0.17.6
- Base gerada com `create-next-app@16.4.6` (`--ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm`).

## Fontes consultadas
- curso-vibecoding (github.com/soumatheusgomes/curso-vibecoding): prompt principal de desenvolvimento, guia de design 4.3, guia de deploy.
- vibe-coding-toolkit (github.com/soumatheusgomes/vibe-coding-toolkit): prompt 11 (base Next.js).
- Documentação do Next.js 16 instalada em `app/node_modules/next/dist/docs/`.

## Ajustes em relação ao template e ao prompt 11
- Fontes Geist do Google removidas (o build baixava da rede); a Satoshi local entra no plano 02.
- `@types/node` 22 (o Vitest 5 exige).
- Sem `export const dynamic` em rotas: incompatível com `cacheComponents`, ligado por padrão.
- Sem Drizzle (ver `architecture.md`). Sem Graphify e sem as skills locais do toolkit nesta etapa (o acesso ao repositório do toolkit pela linha de comando não estava liberado; reavaliar no plano 02).

## Design system (plano 02)
- Portado de `../creatoros/produto/design-system/` (v3) para `app/src/design-system/`: CSS e tokens copiados (sem o `@import` do Google Fonts), 45 componentes reescritos em TSX.
- Testes de paridade: o `bundle.js` original roda nos testes como gabarito (`app/test/ds-oracle.ts`), e as props de todos os `preview.html` originais viram casos de teste (`app/test/ds-previews.ts`).
- ids gerados com `useId` do React (o contador global do original quebraria a hidratação).
- Diferenças mantidas de propósito: ver o fim do `DESIGN.md`.

## Pendências
- Repositório remoto: github.com/ovictormiranda/creator-staffy (privado), ligado no fim do plano 01.
- E-mail do autor nos commits: `ovictormiranda@users.noreply.github.com` (confirmar).
