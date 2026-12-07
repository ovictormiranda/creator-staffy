# 24 — Minhas amostras no Estúdio, várias amostras por produto e ciclos no planejamento

Aprovado pelo Victor em 07/12 (caminho A para o planejamento; opção B para o ciclo novo).

## Pedido
- Card "Minhas amostras" no Estúdio, abaixo do "O que vem a seguir", com o mesmo jeito da lista de Produtos (foto,
  nome, prazo). Ela checa toda hora. Botão "+" para registrar amostra ali (toda amostra é de um produto; produto novo
  vai para a criação de produto). Botão de curadoria: se o produto não está no planejamento, entra.
- A amostra sai da lista só quando ela marca vídeo ou live (o vídeo postado pelo app também conta).
- Um produto tem zero ou muitas amostras. Produto antigo não cria amostra; "pedi" cria aguardando; "recebi" cria com
  a data. A aba Produtos continua mostrando amostras.
- O mesmo produto pode estar várias vezes no planejamento; cada item é um ciclo com a sua gravação e as suas horas.
- Ciclo novo: botão "Fazer curadoria"; o Staffy gera ganchos novos sem repetir os do produto, ou ela escolhe uma
  curadoria anterior do mesmo produto.
- "O que vem a seguir" com a foto do produto (a mesma da página do produto).

## Como
- Banco: sai o índice "uma amostra por produto"; `amostra_entregas.amostra_id`; `nova_amostra`, `mudar_amostra`,
  `remover_amostra`; avisos por amostra. Planejamento ganha `id` e `sessao_id`; a gravação nova liga no item livre
  mais antigo do produto (sem gravação ou com a gravação na lixeira) ou cria um item; `ordenar_planejamento_itens`,
  `tirar_item_planejamento`.
- Entrega sem amostra (e vídeo do app) vai para a amostra recebida mais antiga ainda sem entrega, recebida até o dia.
- Produto com várias amostras mostra na lista a mais urgente.

## Decisões do Claude
- Entrega ligada só quando marcada no cartão daquela amostra; as antigas ficam sem ligação e seguem a regra acima.
- "Remover amostra" existe (pede confirmação) para amostra registrada por engano.
- O botão da amostra no Estúdio é o passo do primeiro ciclo do produto no planejamento; sem ciclo, "Fazer curadoria".
- O "+" lista os produtos (sem os de teste) com busca; "Produto novo" leva à criação de produto.
