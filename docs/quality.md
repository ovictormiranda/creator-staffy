# Qualidade

## Verificações
| Onde | Comando | O que garante |
|---|---|---|
| app | `npm run lint` | ESLint do Next + 350 linhas por arquivo + sem `console` |
| app | `npm run typecheck` | `next typegen` + `tsc --noEmit` |
| app | `npm run test` | Vitest (jsdom; rotas com `// @vitest-environment node`) |
| app | `npm run build` | build sem nenhuma credencial |
| app | `npm run check:bundle` | nenhum segredo nos arquivos do navegador |
| worker | `uv run pytest` | testes, inclusive o limite de 350 linhas |
| worker | `uv run ruff check .` / `ruff format --check .` | lint e formatação |

`make check` roda tudo; o CI (`.github/workflows/ci.yml`) roda o mesmo em cada push e pull request para `main`.

## Processo
Cada entrega: plano → TDD (teste que falha antes do código) → 5 revisões (correção; arquitetura e simplicidade; segurança e dados; testes e casos de borda; diff final, documentação, desempenho e acessibilidade) → `main`.

## Testes de referência do worker (plano 08)
Com os brutos reais já processados (vestido estampado, Clea, blusa morcego, mais um caso com vários arquivos): bordas a ≤ 0,07 s do corte dela, `sync` = 0, 1ª e última palavra corretas, número de vídeos igual ao plano, −14 LUFS ± 1, SSIM ≥ 0,98 contra o Mac (etapa 2) e sessão de ~8 min pronta em até 1 hora.
