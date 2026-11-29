# SourceTag

Etiqueta que diz de onde veio um texto do roteiro. Cada origem tem um formato próprio e sempre um texto, sem depender da cor.

| `source` | Visual | Quando usar |
| --- | --- | --- |
| `ref` | `panel` cheio, ícone de play | O texto veio de um viral de referência analisado. |
| `padrao` | `fill-subtle`, texto `text-2`, sem ícone | Texto padrão do modelo de roteiro. |
| `ia` | contorno `muted`, ícone spark | A IA gerou esta versão. |
| `editado` | contorno tracejado, ícone de lápis | A creator editou à mão. Vence qualquer outra origem. |
| `comentario` | `fill-subtle`, texto `ink`, ícone de balão | Veio de um comentário do público. |

- `inUse` acrescenta o chip `acid` "Em uso": é o único lugar do roteiro com acid. Marque só a versão que vai para o vídeo.
- Não use SourceTag para status de post; para isso existe `Chip`.
