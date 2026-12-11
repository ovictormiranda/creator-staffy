# 28 — Formatos e cores

## Por quê
Vídeos de formatos conhecidos viralizaram com a Vanessa ("1 roupa, 3 formas de usar"). Hoje a geração do roteiro
é livre: o Staffy escolhe ângulos sozinho. Victor quer poder escolher o formato da gravação e, em roupas, usar as
cores da peça no roteiro para ter "storytelling com mais identidade". A creator pode vender qualquer tipo de produto
(roupa, maquiagem, skincare, casa…), então cores e formatos de roupa só aparecem para roupa.

## Metas
- Produto de roupa ganha um campo opcional **Cores** (lista de nomes, ex.: preto, off-white, verde-oliva).
- Cada gravação (ciclo) tem **um formato**, escolhido ao pedir um roteiro novo: na criação do produto e em
  "Pedir ganchos novos ao Staffy" no ciclo novo.
- O roteiro (ganchos, módulos, CTAs) nasce dentro do formato escolhido.
- Seletor de cores na hora de pedir o roteiro: **Não falar / Em parte dos vídeos (padrão) / Em todos**.

## Não metas / anti-metas
- Cores nunca obrigatórias; nunca aparecem fora de roupa (Beleza, Casa, Livros, Outro não veem o campo).
- "Usar a curadoria de dd/mm" (curadoria anterior copiada) não muda de formato: mantém o formato com que foi gerada.
- Nada de esqueleto fixo de roteiro: continua o redator do Staffy (mesma chamada, sem custo extra).
- Sem exemplos virais por formato agora (o banco de exemplos continua por nicho); a lista de formatos fica pronta para
  receber exemplos depois.
- Não mexer no worker (a edição já lê o roteiro; a história do 27 cuida da montagem).

## Restrições
- "Roupa" = nichos Moda e Fitness, o mesmo critério do app para tamanhos (`temTamanhos`).
- Sem migração: cores em `produtos.dados.cores`; formato e modo de cores no conteúdo do roteiro gerado.
- Orçamento: uma chamada do redator como hoje.
- Regras de copy que já valem: nunca citar marca concorrente; nunca inventar preço nem defeito.

## Abordagens consideradas
1. **Formato vira instruções no pedido ao redator (escolhida).** Uma lista de formatos no código (nome, frase para
   ela, instruções, travas). O roteiro sai do mesmo redator (com crítico na criação do produto, variedade, histórico).
2. Igual a 1 + exemplos virais por formato: mais fiel ao que viralizou, mas exige cadastrar exemplos por formato.
3. Esqueleto fixo sem IA para formatos de looks: previsível, mas engessado e genérico.
Victor escolheu a 1, com a regra: formato sempre gera roteiro novo (opção A).

## Formatos
| Formato | Para | Instrução ao redator (resumo) | Travas |
|---|---|---|---|
| Livre | todos | o de hoje | — |
| 1 peça 3 formas de usar | roupa | ganchos prometem 3 jeitos de usar a mesma peça; módulos "Look 1/2/3: …" (como combinar, ocasião) | plano 3 a 4 módulos |
| 1 peça 3 ocasiões | roupa | mesma peça em 3 ocasiões (ex.: trabalho, jantar, fim de semana); módulos por ocasião | plano 3 a 4 módulos |
| Cores: quando usar cada uma | roupa com ≥ 2 cores | cada cor com uma ocasião/combinação; módulo por cor | cores "Em todos"; plano 3 a 4 módulos |
| Unboxing/react | todos | tom de amiga contando um segredo; reação ao abrir e ao provar/usar | — |
| Provador com corpo real | roupa | vestir no corpo real, caimento sem filtro, tamanho que usa | — |
| Teste na câmera | todos | testar o produto ao vivo (ex.: amassar, lavar, durar, aplicar) | — |
| Comparação de preço | todos | "parece caro / vale quanto"; nunca citar marca; preço só se ela informou | — |
| Prós e contras | todos | o contra vem só da descrição dela; nunca inventar defeito; sem contra na descrição, usar "para quem não é" | — |

Formatos "de 3 looks" = 1 peça 3 formas de usar, 1 peça 3 ocasiões, Cores.

## Como funciona
- **Produto (roupa):** formulário de produto novo e edição do produto ganham "Cores (opcional)" — chips: digitar e
  Enter/vírgula adiciona; até 8 cores, 24 caracteres cada.
- **Escolha do formato:** um seletor "Formato do vídeo" (Livre selecionado) com a frase de cada formato.
  Aparece (a) na criação do produto, valendo para a curadoria que o Staffy monta em segundo plano, e (b) no ciclo novo,
  junto de "Pedir ganchos novos ao Staffy". Só lista os formatos válidos para o produto (roupa / nº de cores).
- **Seletor de cores:** só quando o produto tem cores; padrão "Em parte dos vídeos"; formato Cores trava em "Em todos".
  - Em parte: cerca de metade dos ganchos e um módulo por cor falam de cor; o resto sem cor.
  - Em todos: todos os ganchos e módulos usam as cores quando fizer sentido.
  - Não falar: o redator não cita cores.
- **Redator:** o pedido ganha um bloco FORMATO (instruções do formato) e, quando há cores, um bloco CORES (lista +
  modo). "Reescrever com o Staffy" (gancho único e itens) também recebe o formato do roteiro.
- **Roteiro gravado** leva `formato` e `cores_modo`. O plano mostra o formato ("Formato: 1 peça 3 formas de usar").
- **Plano:** formato de 3 looks fixa o tamanho em "3 a 4 módulos"; em "Mudar o plano" as outras opções ficam
  desabilitadas com a explicação "Esse formato mostra 3 looks: o vídeo precisa de 3 a 4 módulos.".
- **Curadoria anterior copiada:** mantém `formato` e `cores_modo` dela.

## O que fica para o builder
- Texto final das instruções de cada formato (seguindo o resumo da tabela) e as frases curtas para ela.
- Onde exatamente o seletor entra no formulário do produto novo e na tela do ciclo novo (seguir os componentes existentes).
- Se o produto deixar de ter cores depois de um roteiro com cores, nada muda no roteiro já gerado.

## Decisões do builder (calls do Claude, para o Victor conferir)
- O seletor de formato (e o de cores) só aparece junto de "Pedir ganchos novos ao Staffy" e na criação do produto;
  "Usar a curadoria de dd/mm" não mostra seletor.
- `formato` e `cores_modo` ficam no conteúdo do roteiro gerado; a sessão copia o roteiro e herda os dois.
- Roteiro sem `formato` (anteriores a este projeto) = Livre, sem bloco de cores. Sem cores no produto,
  `cores_modo = "nao"`.
- O servidor valida a combinação: formato de roupa fora de Moda/Fitness, ou Cores com menos de 2 cores → 400
  `formato_invalido` (a tela nunca manda isso). Cada geração usa as cores atuais do produto.
- A trava de 3 a 4 módulos vale sempre que o roteiro da sessão for de 3 looks, inclusive em curadoria copiada: a
  sessão começa em "3 a 4 módulos" e "Mudar o plano" não deixa trocar.
