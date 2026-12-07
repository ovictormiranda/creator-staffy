# 21 — Planejamento de gravações: "O que vem a seguir" (design)

Data: 06/12/2026 · Pedido da Vanessa, decisões do Victor no chat.

## Intenção

Ela quer decidir o que grava nos próximos dias e fechar o ciclo de cada produto (curadoria → gravação → edição
→ revisão) sem se perder. Uma lista só, sempre atual, em ordem de prioridade, com o próximo passo de cada
produto a um toque.

## Como funciona

- **Card no Estúdio "O que vem a seguir"**: lista numerada (1º, 2º, 3º…). Começa vazia, com "Adicionar
  produtos".
- **Adicionar**: abre a lista de **todos** os produtos dela (inclusive já gravados), com busca por nome e
  rolagem.
  - Tocar num produto: "Adicionar “{nome}” ao planejamento?" → Adicionar / Cancelar. Ele entra no fim da lista.
  - Ou marcar vários (caixas de seleção) e tocar em **Adicionar ao planejamento** (botão fixo embaixo, com a
    contagem: "Adicionar 3 ao planejamento").
  - Produto que já está na lista aparece marcado e desabilitado ("já está no planejamento").
- **Reordenar**: segurar e arrastar para cima/baixo (com alça visível; no computador também com o mouse).
- **Remover**: arrastar para a esquerda mostra "Remover" (sem digitar; é só tirar da lista, nada é apagado).
- **Botão do próximo passo em cada item** (o ciclo conta a partir de quando o produto entrou na lista):
  1. sem curadoria → **Fazer curadoria** (abre o produto na seção Curadoria);
  2. com curadoria e sem gravação começada → **Iniciar gravação** (cria a sessão como hoje);
  3. gravação começada, brutos não enviados para edição → **Enviar para edição** (abre a sessão nessa etapa);
  4. edição em andamento → selo "Em edição" (sem botão);
  5. edição pronta → **Iniciar revisão** (abre a revisão);
  6. revisão concluída → o produto **sai da lista sozinho** (ciclo fechado).
- Mentora vê a lista, sem mexer.

## Decisões (chamadas do Claude)

1. Banco: tabela `planejamento` (creator, produto, posição, adicionado_em), uma linha por produto, com RLS da
   creator; reordenar grava as posições de uma vez. Migração junto com a da lixeira (um backup, um `db push`).
2. "O ciclo conta a partir de quando entrou na lista": uma sessão do produto criada **depois** do
   `adicionado_em` é a que define o passo; sessões antigas não contam (produto já gravado antes volta a mostrar
   "Iniciar gravação", ou "Fazer curadoria" se não tiver roteiro).
3. Sai da lista quando essa sessão chega a "revisão concluída" (validado). Produto ou sessão que vão para a
   lixeira também saem.
4. O card fica logo abaixo de "Seu dia" no Estúdio; com a lista vazia, ocupa pouco espaço.

## Fica com o construtor

Gesto de arrastar (pointer events, sem biblioteca nova, com alternativa por teclado: mover para cima/baixo),
layout da seleção, testes de banco (RLS, posições) e de tela (adicionar um/vários, busca, reordenar, remover,
cada passo do botão).

## Adendo (06/12, aprovado pelo Victor depois do teste no staging)

- O Estúdio fica só com os cards do Acervo, Seu dia, Esta semana e "O que vem a seguir". Saem o carrossel "Meus produtos" (a aba Produtos cobre) e a lista "Suas gravações".
- Começar uma gravação de um produto que não está na lista, por qualquer caminho, coloca o produto no fim (gatilho no banco). Teste e vídeo avulso não entram.
- "Excluir gravação" passa para a página da gravação, no fim, com a mesma confirmação digitando "excluir"; desabilitado com edição andando.
- Sai junto do Estúdio a troca de capa do produto pelo vídeo (que ficava na folha do carrossel); a foto do produto continua pela página do produto.
