# 18 — Curadoria do Staffy com ganchos virais (design)

Data: 06/12/2026 · Autor: Victor (decisões) + Claude (proposta) · Branch: `ganchos-18`

## Intenção

Quando a Vanessa toca em **Pedir para o seu Staffy criar**, a curadoria precisa sair com os ganchos mais fortes que
dá para escrever para aquele produto, com o nome, a descrição e as fotos dele. Hoje o prompt recebe 12 exemplos
soltos do nicho e pede "16 ganchos"; o resultado é genérico. Victor não sabe dizer o que falta; pediu "o melhor
possível". A base é o que já temos de dado real: o método de curadoria (`creatoros/metodo/curadoria.md`,
`roteiro-multiplicacao.md`) e a análise de 494 vídeos de 13 creators de referência
(`creatoros/curadoria/inspiracoes/inspiracoes_creators.{md,xlsx}`).

## Objetivos

1. Ganchos que param o scroll: cada um com fala (3–6 s), headline de capa e ação no 1º segundo contando a mesma
   história, e de tipos que provaram viralizar no mercado dela.
2. Mistura de tipos guiada por dado (mediana de views por tipo), não por acaso.
3. Exemplos do prompt = os ganchos reais com mais views do nicho, de cada tipo.
4. O mesmo padrão no botão **Reescrever com o Staffy** de cada gancho.
5. Victor e Vanessa conseguem comparar antes x depois em produtos reais antes do merge.

## Não-objetivos

- Coletar vídeos novos do TikTok (a coleta continua manual, em conta separada — nunca na conta dela).
- Usar retenção/vendas dos vídeos dela (vem com a segunda onda, quando houver dado do TikTok).
- Mudar telas. A curadoria continua chegando do mesmo jeito (aviso + página do produto).
- Vídeos curtos sem fala (saíram do escopo em 27/11; o prompt para de pedir).

## Anti-objetivos (falhou mesmo que "funcione")

- Ganchos que inventam fato: preço, desconto, resultado no corpo, "esgotou", depoimento. Dado desconhecido vai em
  `[colchetes]` para ela preencher.
- Ganchos que citam outra marca ("dupe da Zara") ou prometem resultado de saúde/corpo.
- 16 ganchos do mesmo jeito ("Gente, olha…", "Você precisa ver…").
- Curadoria que falha mais do que hoje por causa da etapa nova.

## Restrições

- Segredos só no ambiente do Vercel / `_secrets/credentials.env`. Prompts montados só no servidor.
- Rota `/api/produtos/curadoria` roda em `after()` com `maxDuration = 120` s.
- Orçamento: até R$ 500/mês no total; uma curadoria é rara (por produto).
- Backup completo antes de mexer em dados de produção; Victor roda `supabase`, scripts com service role e o deploy.
- Não apagar nada da pasta `creatoros` (só leitura).

## Abordagens consideradas

| | Como | Troca |
|---|---|---|
| A | Um prompt melhor, uma chamada, com o playbook | Mesmo custo/tempo; o modelo se julga sozinho e deixa passar gancho fraco |
| B | Redator + crítico (duas chamadas) | ~2× o custo (centavos), alguns segundos a mais; filtra os fracos |
| **C (escolhida)** | **B + banco real de 479 ganchos com views no banco do Staffy** | **Igual a B, mais um import de dados; exemplos passam a ser os que mais viralizaram** |

Victor escolheu C (06/12/2026).

## Design

### 1. Playbook (constante no servidor, `lib/ia/playbook.ts`)

Os tipos de gancho, do mais forte para o mais comum, com a mediana de views da análise, a fórmula e quando usar.
Nomes iguais aos da planilha (coluna "Tipo de gancho"), para casar com o banco:

| Tipo | Mediana | Fórmula curta |
|---|---|---|
| Resposta a comentário | 3,1M | Comentário real/plausível na tela + resposta mostrando |
| Comparação/dupe | 1,57M | "Uma custa X, essa custa Y" / "parece de loja cara" (sem citar marca) |
| Identidade/estilo | 1,5M | "A peça oficial de quem…" / "mulheres que…" |
| Unboxing/teste | 1,46M | "Será que funciona?" + abrir/testar na hora |
| Storytelling/cena | 1,09M | Cena curta com alguém ("minha amiga veio aqui e…") |
| Dor/corpo específico | 1,09M | Dor nomeada ("pra quem é baixinha", "pochete marcando") + prova |
| Hype/viral/estoque | 983 mil | "Finalmente entendi o hype…" (sem inventar estoque) |
| Demonstração/desejo | 833 mil | Mostrar o efeito desejado no 1º segundo |
| Âncora/choque de preço | 777 mil | Preço com ironia/emoção ("meus sentimentos pra quem pagou mais") |
| Achado/descoberta | 701 mil | "Olha o que eu achei…" com detalhe concreto |
| Quebra de objeção | 664 mil | "Achei que era caro / que ia marcar… olha" |

Regras do playbook (do método + análise):
- Fala de até ~20 palavras (3–6 s), em PT-BR falado, conversa de amiga, nome/substantivo do produto na fala.
- Ação de câmera no 1º segundo (o que ela faz enquanto fala).
- Headline de capa até 8 palavras que **complementa** a fala (não repete); uma palavra-chave em CAIXA ALTA permitida.
- Uma ideia por gancho, específica (número, detalhe visível na foto, dor nomeada) — nada genérico.
- No máximo 2 ganchos do mesmo tipo; pelo menos 6 tipos diferentes nos 16.
- Lista de clichês proibidos (ex.: "Gente,", "Você precisa ver isso", "Olha que lindo", "Simplesmente apaixonada").
- Sem emoji na fala; sem inventar fato (preço, desconto, resultado, estoque); sem citar outras marcas; sem promessa de saúde/corpo.
- Em Moda/Fitness, o tamanho dela ("uso P e visto 36") pode virar gancho de dor/prova.

### 2. Banco real de ganchos (dados, sem mudar o esquema)

- Importar a aba **Banco de ganchos** (479 linhas: nicho, tipo, headline, fala, views) para `referencias`, tipo
  `exemplo` (o mesmo que o app já lê, chave = nicho do app), acrescentando `v` (views) a cada item `{t, g, h}`.
- Mapa de nicho: Moda/acessórios → Moda · Beleza/maquiagem → Beleza · Fitness → Fitness · Outros → Outro.
- Junta com os exemplos que já existem (sem duplicar pela fala normalizada); os antigos ficam sem `v`.
- Script `app/scripts/importar-ganchos.ts` (lê um JSON exportado da planilha, gera o upsert; modo `--seco` mostra a
  contagem por nicho/tipo sem gravar). Victor roda em staging, confere, faz backup e roda em prod.
- Seleção para o prompt (`exemplosParaPrompt`): por tipo do playbook, os de maior `v` do nicho do produto; completa
  com outros nichos se faltar; ~2 por tipo, até 24 no total.

### 3. Curadoria em duas chamadas (`lib/produtos/curadoriaIa.ts`)

1. **Redator** (modelo do roteiro, com as fotos): primeiro lista os ângulos do produto (o que se vê nas fotos,
   público, dores, desejos, objeções, faixa de preço se ela disse), depois escreve **28 ganchos** cobrindo os tipos
   do playbook (cada um com `tipo`, `texto`, `headline`, `acao`), 14 módulos e 6 CTAs. Recebe o playbook, os
   exemplos reais selecionados e as edições que ela já fez nas sugestões (jeito de falar).
2. **Crítico** (mesmo modelo, só texto): recebe os ângulos e os 28 ganchos; dá nota 1–10 em parar o scroll
   (1º segundo, especificidade, curiosidade/emoção, verdade, cara dela); pode afiar a frase de um gancho sem trocar
   o tipo; devolve os **16 melhores** respeitando a mistura (≤ 2 por tipo, ≥ 6 tipos), do mais forte para o mais fraco.
3. **Se o crítico falhar** (tempo, JSON inválido): o código escolhe 16 dos 28 do redator com a mesma regra de
   mistura, na ordem em que vieram. A curadoria não falha por causa do crítico.
- Tempo: redator até 65 s, crítico até 35 s (cabem nos 120 s com folga para gravar e avisar).
- O JSON final continua o mesmo `RoteiroProduto` (com `curtos: []`).

### 4. Reescrever com o Staffy (`promptItem`, tipo gancho)

Mesmo playbook e mesmos exemplos reais; pede **um** gancho de um tipo que ainda falta (ou está menos presente) no
roteiro, sem repetir os atuais. Uma chamada só (é um toque e ela espera na tela). Módulo e CTA seguem como estão.

### 5. Comparativo antes x depois (aceite)

Script `app/scripts/comparar-curadoria.ts` que roda o prompt de hoje e o novo para 3 produtos reais (Regata
Poliamida, Kit 3 t-shirts Clea Store, Conjunto academia) e gera um `.md` + `.pdf` lado a lado (regra do Victor:
roteiro sempre com PDF). Victor e Vanessa escolhem; se o novo não ganhar, não vai para prod.

## 6. Variedade: nada de "o mesmo gancho de sempre" (pedido do Victor, 06/12/2026)

Quem escreve é a IA do Claude. O banco ensina **o que funciona** (tipos, estrutura, ritmo); não é uma lista para
reaproveitar. A Vanessa nunca pode ter a impressão de que chega toda hora o mesmo gancho, o mesmo módulo ou o mesmo
CTA, nem de um produto para o outro.

- **Escrito para o produto:** todo gancho, módulo e CTA é escrito pelo Claude a partir do que é daquele produto
  (fotos, descrição, ângulos). No máximo 3 dos 16 ganchos podem ser adaptação próxima de um gancho do banco, e esses
  levam a etiqueta **referência** (como no método); os outros são originais.
- **Memória do que ela já recebeu:** o redator recebe os ganchos, módulos e CTAs dos roteiros mais recentes dela
  (outros produtos, até ~60 frases) com a ordem "não repita nem parafraseie, nem a abertura". O crítico também recebe
  essa lista e corta o que soar igual.
- **Exemplos que giram:** em vez de sempre os mesmos 2 de maior views por tipo, sorteia entre os 8 melhores de cada
  tipo do nicho (peso pelas views). Cada produto vê um conjunto diferente de exemplos.
- **Checagem no código (rede de segurança):** antes de gravar, cada gancho é comparado (palavras normalizadas) com
  os exemplos do banco e com o histórico dela; parecido demais com um que não é "referência" vai para o fim da fila
  (`ganchos_alt`) e entra o próximo da nota. Mesma checagem nas aberturas: no máximo 2 ganchos começando com as
  mesmas 2 palavras.
- **Módulos e CTAs também:** o redator escreve 6 CTAs novos no tom dela, diferentes dos usados nos produtos
  anteriores; os CTAs fixos do banco viram só opções de reserva (`ctas_alt`), não a primeira escolha.
- **Reescrever com o Staffy:** recebe o mesmo histórico e não devolve nada que ela já tenha no roteiro ou em outro
  produto recente.

## Decisões tomadas na revisão do design (chamadas do Claude, Victor confere)

1. **Mistura que não fecha 16:** se os ganchos aprovados não fecham 16 com ≤ 2 por tipo, o limite sobe para 3 por
   tipo e completa pela nota. Só se a IA trouxer menos de 16 ganchos ao todo é que entram os do banco (como hoje),
   marcados com o tipo do banco.
2. **Onde o banco mora:** os 479 ganchos entram como referência **global** (`creator_id` nulo), porque são dado de
   mercado. `curadoria()` passa a **juntar** a lista global de exemplos com a da creator (hoje a da creator substitui
   a global inteira). Nichos sem banco próprio (Casa, Livros) usam o de Outro e completam com os demais.
3. **Rota antiga `/api/ia/roteiro`** (usada por `Preparando` quando a sessão começa sem roteiro, 45 s, sem fotos):
   passa a usar o prompt novo do redator numa chamada só, pedindo 20 ganchos; o código escolhe 16 com a regra de
   mistura. Sem crítico (não cabe em 45 s).
4. **Quando o banco entra em prod:** o import em prod acontece junto com o merge, depois do comparativo aprovado.
   Em staging pode entrar antes. Os itens novos entram **depois** dos exemplos atuais, então o prompt de hoje (que lê
   os primeiros 12–15) não muda até o merge, e o comparativo tem uma linha de base limpa.
5. **Tempo e tamanho:** redator até 75 s e 12.000 tokens; crítico até 30 s e 4.000 tokens (constantes, ajustáveis
   pelo comparativo). Se o redator estourar o tempo, a curadoria falha como hoje (o aviso pede ajuda); o crítico
   nunca derruba.
6. **Ganchos recusados pelo crítico:** vão para `ganchos_alt` na frente dos do banco, na ordem da nota, para o
   **Outra versão** puxar os melhores primeiro.

## O que fica para o construtor

- Texto exato do prompt (redator, crítico, item), dentro das regras acima.
- Forma do JSON intermediário (ângulos, notas) — só o final é fixo.
- Testes: variedade (sorteio de exemplos muda entre produtos com a mesma semente diferente, checagem de parecido
  contra banco e histórico, limite de 3 "referência", aberturas repetidas), seleção de exemplos, regra de mistura (inclusive no fallback), montagem dos prompts (contém playbook,
  exemplos, edições, sem curtos), fallback do crítico, import (mapa de nicho, sem duplicar, `--seco`).
