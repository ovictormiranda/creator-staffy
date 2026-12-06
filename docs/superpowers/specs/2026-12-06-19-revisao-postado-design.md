# 19 — Revisão: marcar postado, bolinhas à vista e placar (design curto)

Data: 06/12/2026 · Aprovado por Victor no chat (pedido da Vanessa).

**Por quê:** na revisão ela aprova, mas não consegue dizer que já postou; e com as bolinhas numa fileira só ela
perde a visão do que falta.

**O que muda (tela da sessão, etapa Revisão):**
1. **Placar no topo:** `Total 30 · Aprovados 10 · Reprovados 2 · Postados 5`, atualizando a cada decisão.
2. **Bolinhas todas à vista:** voltam a quebrar linha (desfaz a fileira rolável do plano 17), mantendo 44 px.
3. **Cores das bolinhas:** pendente = neutra; reprovado = vermelho; aprovado e ainda não postado = **lilás**;
   postado = **verde com ✓ pequeno** (o verde passa a ser "terminei esse"). Nome acessível diz o estado
   ("Vídeo 3, aprovado, falta postar" / "Vídeo 3, postado").
4. **Botão no fim da página "Marquei que postei":** desabilitado enquanto o vídeo não estiver aprovado (com a
   dica "Aprove o vídeo para marcar como postado"); abre o "Quando você postou?" do Acervo (hoje preenchido,
   sem data futura). Já postado: o botão vira "Postado em 06/12" e abre o mesmo modal para trocar a data ou
   desmarcar.
5. Mentora só vê (sem botão).

**Abordagens:** reaproveitar o `Postei` (modal) e a rota `postar` que o Acervo já usa — escolhida, é o mesmo
dado e o mesmo comportamento; criar um fluxo novo — descartado (duas formas de marcar a mesma coisa).

**Fica com o construtor:** onde exatamente fica o placar no layout, o tom do lilás dentro dos tokens.
