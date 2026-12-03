# Creator Staffy — plano 07h: Acervo da creator (painel, brutos e editados)

## Por quê

Depois de "Mandar para edição" a sessão sumia do Estúdio e não havia caminho de volta (teste da Clea no staging, 03/12). A creator precisa de um lugar fixo para ver tudo o que gravou e o que virou disso: os brutos que enviou ou gravou no app, cada edição com seus vídeos, o que já postou, e números do período. Isso também é a base de dados do futuro "sonho e plano" (relatório semanal do Staffy — registrado no roteiro, fora deste plano).

Ordem combinada com o Victor em 03/12: 08a (reteste → prod) → **07h Acervo** → 08b → bateria de testes no iPhone com a Vanessa.

## O que é sucesso

- A aba "Vídeos" vira **Acervo**, com busca por produto e três partes: **Painel**, **Brutos**, **Editados**.
- Do Estúdio, 4 contadores fixos (mostram 0 quando vazios) levam ao Acervo já filtrado: **Falta enviar**, **Em edição**, **Para revisar**, **Falta postar**.
- Ela consegue editar de novo uma sessão já editada, com confirmação e motivo; a edição anterior continua lá ("Edição 1", "Edição 2").
- O que é técnico (log, vídeos barrados, baixar bruto, marcar como editado) só o operador vê, e não fica mais no Mais.

## Não é objetivo

- Sonho e plano, relatório semanal (ideia registrada no roteiro).
- Placar/histórico/lixeira completos (07e), abas de referência (07f), tela de operador completa (07g), reprocessar a partir de uma etapa (08b).
- Mudar o worker além de gravar a edição (`job_id`) em cada vídeo.

## Anti-objetivos

- Ela não achar onde está um vídeo (o Acervo tem que ser o lugar óbvio).
- Uma nova edição apagar ou esconder a anterior, ou tirar um vídeo da lista de postados.
- Mostrar log técnico para a creator.
- Deixar o app pesado no iPhone (gráficos sem biblioteca nova).

## Abordagens

- **Escolhida (Victor, 03/12): montar o Acervo sobre o que já existe** — páginas do app e consultas no banco (RLS), gráficos em SVG na própria página no estilo dos cartões, cada vídeo ligado a uma edição (`videos.job_id`).
- Descartada: biblioteca de gráficos (peso no iPhone para 5–6 gráficos simples).
- Descartada: painel separado do Acervo (mais um lugar para procurar).
- Editar de novo: **ficam as duas edições** (escolha do Victor); descartada a substituição (perde histórico e o que já foi postado).

## Como funciona

### Conceito de "edição"
- Uma edição é um pedido de edição (`jobs`) de uma sessão. Os vídeos publicados por um job ficam com `videos.job_id = job.id` (o worker passa a gravar isso em `publicar_videos`).
- Vídeos que já existem (migrados do protótipo e os da Clea) recebem `job_id` do job `pronto` mais recente da sessão quando houver; os que não tiverem job ficam com `job_id` nulo e aparecem como "Edição 1" da sessão.
- Numeração: "Edição N" pela ordem de criação dos jobs da sessão que geraram vídeos (o grupo sem job conta como a primeira).
- Duas edições convivem sem mudar o worker: `publicar_videos` só insere; cada vídeo tem id novo e arquivo `c/<creator>/final/<sessao>/<video>.mp4`; o `n` não é único (cada edição recomeça em 1 e a tela mostra o `n` dentro da edição); a pasta de trabalho do worker é por job.
- Datas usadas no painel: bruto = `brutos.created_at` (minutos = `duracao_s`); editado = `jobs.terminado_em` (sem job: `videos.created_at`); revisão = data dos eventos `aprovar`/`reprovar` em `eventos`; postado = `videos.postado_em`. Nada novo para guardar.

### Painel (dashboard)
- Período: **Dia / Semana (seg–dom) / Mês** com ◀ ▶ para voltar e avançar, ou **De–Até** escolhido; padrão = mês atual. Fuso America/Sao_Paulo. O período vai na URL (volta igual ao recarregar).
- Números (cartões grandes): brutos no período (gravações com bruto enviado + minutos gravados), vídeos editados, postados, faltam postar (agora, não só do período), produtos diferentes editados, aprovação na revisão (% aprovados entre os revisados no período).
- Gráficos (SVG): postagens por dia (barras), vídeos editados por produto (barras horizontais, top 8), funil do período (brutos → editados → aprovados → postados).
- Respeita a busca por produto (se ela filtrar um produto, o painel mostra só ele).

### Brutos
- Uma linha por gravação (sessão com bruto, ou avulso): produto, data, arquivos (nome, tamanho; takes do app agrupados "N takes"), e o estado: **Falta enviar** (sessão `bruto` sem arquivo enviado ou com envio pela metade) · **Pronto para editar** (`bruto` com arquivo enviado, não mandado) · **Em edição** (job `na_fila`/`processando`, com a barra de progresso do 08a minimizada) · **Editado** ("N vídeos · Edição 2") · **Precisa de ajuda** (texto do 08a: não precisa enviar de novo).
- Ações: **Enviar** (abre a sessão no envio), **Mandar para edição**, **Ver andamento** (abre a sessão), **Ver resultado** (Editados filtrado na sessão), **Editar de novo**.
- **Editar de novo**: confirmação "Esse vídeo já foi editado. Tem certeza que deseja multiplicar de novo?" → "Conte-nos o motivo, para que possamos melhorar a sua experiência" (obrigatório, até 500 caracteres) → cria um novo job da mesma sessão com os mesmos brutos (fora da lixeira). Não permitido com uma edição andando. Motivo guardado no job e como evento (`reeditar`), e aparece para o operador.

### Editados
- Grupos por edição (mais recentes primeiro): capa, produto, "Edição N · dd/mm", "28 vídeos · 12 aprovados · 5 postados".
- Filtro: **Todos / Não postados / Postados** (o "postar" do 07d vira este filtro) e por revisão (**Para revisar**).
- Tocando num grupo, abre a lista dos vídeos daquela edição: capa, n.º, headline, selo de revisão (pendente/aprovado/reprovado) e de postado ("Postado dd/mm"), **Salvar**, **Postei** (como no 07d) e o botão **Revisar esta edição**.
- **Revisar esta edição** abre a revisão do 07d só com os vídeos daquela edição (`/app/sessao/<id>?edicao=<job>`; sem `edicao`, a mais recente).
- Estado da sessão numa nova edição (decisão minha): "Editar de novo" faz o mesmo que "Mandar para edição" hoje — a sessão volta para `gravado` (a barra do 08a aparece, a revisão espera os vídeos). Quando a Edição 2 chega, ela toca "Iniciar revisão" de novo; o cronômetro **soma** ao tempo já gravado na sessão, e "Concluir revisão" fecha de novo. Os vídeos da Edição 1 mantêm aprovação e postagem.

### Busca
- Campo no topo do Acervo, filtra por nome do produto (sem acento, sem maiúsculas) em Painel, Brutos e Editados; fica na URL.

### Estúdio
- Os 4 contadores ficam sempre (0 quando vazio) e levam a: Falta enviar → Brutos filtrado; Em edição → Brutos filtrado; Para revisar → Editados filtrado "Para revisar"; Falta postar → Editados filtrado "Não postados".
- O que cada um conta (decisão minha): **Falta enviar** e **Em edição** contam gravações; **Para revisar** conta vídeos pendentes; **Falta postar** conta vídeos aprovados e não postados. O filtro "Não postados" mostra exatamente esses (reprovado não se posta), então o número bate com a lista.
- O cartão "Falta enviar" e o "Em edição" (com produtos) do 08a viram esses contadores (sem lista separada).

### Operador
- No Acervo › Brutos, o operador vê, em cada gravação, **Detalhes técnicos** fechado: log resumido, vídeos barrados e o motivo, motivo do "editar de novo", **Baixar** cada bruto e **Marcar como editado** (o plano B do 07c1).
- Na sessão, o operador vê o mesmo "Detalhes técnicos" abaixo da barra de progresso.
- "Brutos para editar" sai do Mais.

### Rotas e banco
- `/app/videos` → `/app/acervo` (o endereço antigo redireciona). Aba do menu: "Acervo".
- Banco: `videos.job_id` (FK, índice) + backfill; `publicar_videos` grava `job_id`; `jobs.motivo` (re-edição); `reeditar_sessao(p_sessao, p_motivo)` (dona/operador; sessão com pelo menos uma edição terminada e nenhuma andando; cria job `na_fila`; evento `reeditar`). O painel é calculado no app sobre o acervo lido página por página (decisão do plano: o período muda sem ir ao servidor).
- `POST /api/sessao/reeditar {sessaoId, motivo}`.

### De quem é o Acervo
- Igual à aba Vídeos hoje: o Acervo mostra a creator atual (`creatorAtual()`); operador e mentora trocam de creator como já trocam. Mentora só vê.
- Avulso e vídeo único são sessões (`sessoes.tipo`), então aparecem em Brutos com as mesmas regras; como gravar e editar esses dois tipos é do 08b.

## Restrições

- Mesmas do app: Next.js 16 (cacheComponents), RLS, rotas `POST /api/<área>/<ação>` com `lerPedidoJson`, Zod 4, testes Vitest + SQL; textos em português do Brasil; toque ≥ 44 px; iPhone primeiro.
- Mentora só vê (sem Mandar/Editar de novo/Postei).
- Bruto nunca é apagado (Liberar espaço do 07d continua igual).

## O que fica para quem constrói

- Layout exato do painel e dos grupos; cores e tamanhos dos gráficos (dentro do design system).
- Como o "De–Até" é escolhido (dois campos de data).
- Paginação/limite das listas (centenas de vídeos: pode carregar tudo da creator e filtrar no app).
- Nome interno das funções e componentes.
