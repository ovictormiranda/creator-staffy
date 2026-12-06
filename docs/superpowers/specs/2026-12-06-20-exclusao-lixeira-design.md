# 20 — Excluir produtos e sessões, com lixeira de 30 dias (design)

Data: 06/12/2026 · Aprovado por Victor no chat (pedido da Vanessa) — caminho A.

## Intenção

A Vanessa quer tirar da frente produtos e sessões de curadoria que não usa mais (testes, duplicadas,
abandonadas), sem medo de perder algo para sempre: tudo vai para a lixeira e pode voltar em até 30 dias.

## Objetivos

- Excluir **produto** e **sessão** arrastando o item para a esquerda (celular e iPad) e por um botão
  **Excluir** na página do produto e na folha da sessão (computador e para quem não conhece o gesto).
- Confirmação forte: modal "Excluir “Nome”?" com o que acontece e um campo "Digite excluir para confirmar";
  o botão Excluir (vermelho) só libera com o texto certo (sem diferenciar maiúsculas e espaços nas pontas).
- **Lixeira** em **Mais › Lixeira**: lista o que foi excluído, há quantos dias, quantos faltam, e **Restaurar**.
- Depois de 30 dias a limpeza automática que já existe apaga os arquivos (como hoje para sessões e vídeos).

## Não-objetivos

- Excluir vídeos um a um pela revisão (o Acervo já tem o descarte do operador).
- Esvaziar a lixeira na hora (fica para depois, se ela pedir).

## Anti-objetivos

- Perder algo sem querer: um toque errado nunca exclui; restaurar devolve exatamente o que saiu junto.
- Quebrar uma edição em andamento.

## Decisões

1. **Produto excluído leva junto** as sessões dele (e, com elas, brutos e vídeos editados, que já seguem a
   sessão na limpeza). Restaurar o produto devolve as sessões que saíram junto com ele — e só essas (uma sessão
   que ela já tinha excluído antes continua na lixeira).
2. Vídeos já postados continuam no TikTok; só saem do app.
3. **Sessão com edição em andamento** não pode ser excluída: o lixo aparece apagado com "Espere a edição
   terminar".
4. **Mentora** não exclui nem restaura.
5. Produto e sessões na lixeira somem de todas as telas e listas (Estúdio, Produtos, Agenda, Acervo, avisos de
   amostra), e não entram na curadoria nem no histórico do Staffy.
6. Banco: produtos ganham `na_lixeira_em` (sessões e vídeos já têm). A exclusão e a restauração são funções no
   banco (uma transação só), com a regra de permissão no próprio banco. Migração com backup antes, rodada pelo
   Victor.
7. Gesto: arrastar mostra a lixeira atrás do item; soltar além de ~40% abre o modal; menos que isso volta.
   Tocar no item continua abrindo como hoje.

## Textos

- Modal produto: "Excluir “{nome}”?" / "Vai para a lixeira com as gravações e os vídeos dele. Você pode
  restaurar em Mais › Lixeira por 30 dias." / campo "Digite excluir para confirmar" / Cancelar · Excluir.
- Modal sessão: "Excluir esta gravação?" / "Vai para a lixeira com os vídeos dela. Você pode restaurar em
  Mais › Lixeira por 30 dias."
- Lixeira vazia: "Nada na lixeira."
- Item: "{nome} · excluído há 3 dias · some em 27 dias" + Restaurar.

## Fica com o construtor

Como o arrastar é implementado (pointer events, sem biblioteca nova), o layout da lixeira, os testes de banco
(permissão por papel, restauração exata, idempotência) e de tela (gesto, modal, texto de confirmação).
