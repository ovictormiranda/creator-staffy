# Creator Staffy — plano 07d: revisão, vídeos e aviso de espaço

Data: 03/12/2026 · Autor: Victor (com o Claude, sessão de brainstorming) · Status: rascunho para aprovação

## 1. Intenção

Fechar dentro do app o caminho da Vanessa depois da edição: revisar cada vídeo editado (assistir; headline, legenda e hashtags; aprovar ou reprovar), salvar no iPhone, postar no TikTok, marcar como postado com a data e ver o que falta postar. Junto vem o aviso de espaço: os brutos em 4K enchem os 10 GB grátis do R2, e ela decide o que apagar, salvando antes no iPhone se quiser.

Objetivo final combinado em 03/12 (antes de ela testar): Mandar para edição → processamento em segundo plano (plano 08) → notificação de pronto → revisão → salvar no iPhone → postar → marcar postado com a data → ver o que falta postar. Este plano entrega tudo menos o processamento e a notificação de pronto (08). Até o 08, a revisão é conferida com os vídeos migrados do protótipo.

Ordem do que falta (03/12):
1. 07d (este).
2. 08, processamento.
3. Bateria de testes com ela.
4. 07e, 07f, 07g, 09.
5. 10, virada.
6. 11, nuvem.

## 2. Metas, não metas e antimetas

**Metas**
- **Revisar (porte do protótipo).** Na sessão com vídeos editados aparece "N vídeos prontos" e "Iniciar revisão". Iniciar liga o cronômetro da revisão e leva a sessão para a etapa `validando`; "Concluir revisão" leva a `validado`, com aprovados e reprovados contados. As etapas mantêm os nomes do protótipo, porque os dados migrados já as usam.
  - Um vídeo por vez, com a fileira de bolinhas do protótipo para pular entre eles (verde = aprovado, vermelho = reprovado).
  - Player do vídeo, com a capa como pôster.
  - Headline, legenda e hashtags com os mesmos controles do roteiro: anterior, trocar, editar e ✨ IA. Para a IA, usar a rota de IA do 07b2 com as regras do protótipo (headline até 8 palavras, legenda de 1 a 2 frases no tom de amiga, 5 hashtags). Ao lado, copiar.
  - "Copiar legenda + hashtags" (legenda, linha em branco, hashtags).
  - **"Salvar no iPhone":** abre o menu do iPhone com o arquivo do vídeo ("Salvar vídeo" vai para as Fotos). Onde isso não existir, baixa o arquivo. A primeira vez que a dona baixa fica registrada (como no plano 06).
  - "Aprovar ✓" já pula para o próximo sem decisão; "Desaprovar" volta para pendente.
  - "Reprovar ✗" exige o motivo; o reprovado pode voltar a pendente.
  - Toda mudança (texto, aprovar, reprovar, voltar) vira evento do DNA, como no 07b2. O tempo de revisão por vídeo é somado (`tempo_revisao_ms`).
- **Aba Vídeos (arquivo).** Hoje mostra "em breve".
  - Mostra os vídeos aprovados, agrupados por gravação (produto e data), com os mais recentes primeiro.
  - Filtros: **Não postados** (padrão), Postados e Todos.
  - Cada vídeo mostra capa, n.º e headline, "Salvar" (o mesmo "Salvar no iPhone") e "Postei".
  - **"Postei"** pergunta a data, já preenchida com hoje; ela pode trocar. Grava `postado_em` com essa data e vira evento do DNA. Um vídeo postado mostra "Postado dd/mm ✎", para trocar a data ou desmarcar.
  - Por gravação: "Marcar todos como postados", com uma data.
  - Tocar no vídeo abre os mesmos detalhes da revisão, para copiar os textos de novo.
- **Estúdio.** "Para revisar" leva às sessões com vídeos pendentes. Quando houver vídeos aprovados ainda não postados, aparece um cartão "Falta postar: N", que leva à aba Vídeos.
- **Aviso de espaço.**
  - Uma vez por dia, a rotina do servidor mede o espaço ocupado no R2: total e por creator. Hoje o limite é 10 GB (configurável).
  - Passando de 80% do limite, cada creator com brutos de vídeos já editados recebe uma notificação no iPhone (pelos avisos do 07b1), no máximo uma por semana. O Estúdio mostra um aviso fixo: "Seu espaço está quase cheio. Libere os vídeos brutos que já foram editados."
  - O aviso abre **Liberar espaço**: a lista dos brutos de sessões já editadas, com produto, data, nome e tamanho, os maiores primeiro.
  - Cada bruto tem **"Salvar no iPhone"** (baixa o original, que vai para o app Arquivos) e uma marcação para apagar.
  - "Apagar os marcados" pede confirmação com o total que vai ser liberado. Só então os brutos vão para a lixeira (plano 06: removidos de vez do R2 depois de 30 dias, pela rotina que já existe).
  - O espaço só é liberado de fato depois desses 30 dias. A tela diz isso.
- **Dados.** Mudanças nos vídeos (status, motivo, textos, tempo, postado) passam por rotas do servidor validadas com Zod, como no resto do app. O RLS continua decidindo quem pode escrever: dona e operador; a mentora só lê.

**Não metas**
- O processamento que cria os vídeos e a notificação de "vídeos prontos" (plano 08).
- Postar direto no TikTok pela API.
- Placar e lixeira completa (07e). Aqui só entra o aviso de espaço com a escolha dos brutos.
- Apagar vídeos editados (só brutos).

**Antimetas**
- Qualquer bruto ou vídeo apagado sem o toque e a confirmação dela.
- Perder uma edição de texto ou uma aprovação (fechar o app no meio, internet caindo).
- Marcar como postado com a data errada sem dar para corrigir.

## 3. Restrições

- Mesmo stack e padrões: Next.js 16, React 19, Supabase com RLS, rotas `POST /api/<área>/<ação>` com Zod e deps injetáveis, testes dourados contra o protótipo (`creatoros/produto/app/app.js`, leitura apenas) para as regras de revisão.
- A mídia sai pelas rotas do plano 06 (`/api/media/video|capa|bruto/<id>`, link do R2 de 1 hora). Não há rota nova de mídia.
- Vercel Hobby: uma rotina diária (a medição de espaço pode ir na rotina de limpeza que já existe).
- Notificações pelos avisos do 07b1 (Web Push), que já funcionam no iPhone.
- Textos em português do Brasil.

## 4. Abordagens

O Victor deixou o "como" comigo. Decisões do Claude:
- **Revisão:** portar a do protótipo (regras com teste dourado) e não redesenhar. Ela já conhece, e os dados migrados seguem o mesmo formato.
- **Salvar no iPhone:**
  - *Vídeo editado (poucos MB):* o menu de compartilhar do iPhone com o arquivo, para ir direto às Fotos.
  - *Bruto (centenas de MB a GB):* o download comum para o app Arquivos, porque montar o arquivo na memória para o menu de compartilhar travaria o iPhone.
- **Medir o espaço:** listar os objetos do bucket uma vez por dia e somar.
  - *Descartado:* somar pelos tamanhos do banco, porque capas e vídeos não guardam o tamanho, e o número sairia errado.
  - *Descartado:* a API de métricas da Cloudflare, porque pede mais um token e mais uma conta configurada.
- **Escrita nos vídeos:** rotas do servidor com o cliente de quem está logado, por uma função do banco que confere o papel.
  - *Descartado:* liberar mais colunas para o app gravar direto. Isso espalha a regra.

## 5. Desenho (resumo)

- **Banco:**
  - funções para o que a dona e o operador mudam num vídeo (revisar, textos, postado) e na sessão (iniciar e concluir a revisão), conferindo papel e etapa;
  - tabela de medição do espaço (por creator e total, com data);
  - marca da última notificação de espaço por creator.
- **Servidor:**
  - `POST /api/videos/<acao>` (revisão, textos, postado, em lote por gravação);
  - `POST /api/espaco/<acao>` (lista para liberar, apagar marcados);
  - medição e notificação na rotina diária.
- **Telas:**
  - revisão dentro da sessão (etapas `gravado` com vídeos, `validando` e `validado`);
  - aba Vídeos;
  - cartões no Estúdio ("Para revisar", "Falta postar", aviso de espaço);
  - tela Liberar espaço.
- **Biblioteca:** regras puras da revisão (próximo pendente, contagens, textos com histórico, copiar), com teste dourado.

## 6. Testes

- **Unidade e dourados:** regras de revisão (aprovar pula para o próximo, motivo obrigatório, contagens ao concluir, histórico dos textos).
- **Banco:** papéis nas funções (dona e operador escrevem; mentora e quem é de fora não), etapas e postado com data.
- **Rotas:** Zod e papéis.
- **Telas:**
  - revisão completa;
  - Postei com a data trocada, desmarcar e marcar todos;
  - filtros da aba Vídeos;
  - Liberar espaço: salvar, marcar e confirmar.
- **Rotina:** medição com R2 falso e notificação no máximo uma vez por semana.
- **Staging:** revisão e aba Vídeos com os vídeos migrados; Liberar espaço com brutos de teste.

## 7. Fica com quem constrói

- Desenho fino das telas, seguindo o protótipo e o design system.
- Quanto tempo a notificação de espaço espera para repetir (padrão: uma semana).
- O texto da data no "Postei".
- Paginação da aba Vídeos se ela crescer.

## 8. Decisões do Claude depois da leitura do revisor (conferir)

- **Salvar sem perder nada.** Cada mudança vai ao servidor na hora. Se falhar, a tela mostra "não salvo" e tenta de novo, como o salvamento da preparação (07b2). Não há revisão offline.
- **Regras de etapa: vale o protótipo.**
  - "Concluir revisão" funciona com vídeos ainda pendentes; contam só aprovados e reprovados.
  - Depois de `validado`, ela continua podendo aprovar, reprovar e editar textos, sem a sessão voltar de etapa.
  - Na aba Vídeos só se marca postado e se copia ou salva. Aprovar e editar ficam na revisão da sessão.
  - `validando` e `validado` não precisam de mudança no banco: a coluna de etapa não tem lista fechada, e o salvamento do 07c1 não mexe nessas etapas.
- **Postei.**
  - Só vídeo aprovado pode ser marcado.
  - A data escolhida é gravada ao meio-dia de Brasília (`postado_em`), para não virar o dia anterior por fuso.
  - Se um vídeo postado for desaprovado, a data do post fica guardada.
- **Quais brutos aparecem para apagar** (conservador, para nunca sumir a única fonte de um vídeo a refazer): só os de sessões em `validado`, sem nenhum vídeo reprovado nem pendente, e com o pedido de edição concluído.
- **Quem apaga e quem é avisado.** Só a dona: ela recebe a notificação e o aviso, e é quem confirma. O operador vê a lista de Liberar espaço só para ler.
