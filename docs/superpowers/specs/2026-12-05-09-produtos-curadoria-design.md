# Creator Staffy — plano 09: aba Produtos, Curadoria e Estúdio

## Por quê

Feedback da Vanessa em 04/12. Ela usa o app todo dia para vários produtos, mas não tem lugar onde ver um produto do começo ao fim. O Histórico do Estúdio só mostra sessões soltas, o cadastro de produto fica escondido dentro da agenda, e a geração de roteiro pela IA prende a tela por até um minuto. "Programar" e "+ Compromisso" fazem a mesma coisa. Ela também não entende onde cada gravação está no caminho até postar.

Ela chama de **curadoria** a etapa de montar o roteiro (ganchos, módulos, CTAs), seja com a IA, seja pesquisando no TikTok e anotando no app. Victor, 05/12: a etapa passa a se chamar **Curadoria** em todo o app; a análise de vídeos virais feita à mão pelo Victor passa a se chamar sempre **curadoria profunda**.

## O que é sucesso

- **O produto num lugar só:** ela abre a aba Produtos, acha o produto e vê tudo dele: as marcas, a etapa, a curadoria com as ideias da IA, os brutos, as edições e os textos.
- **Cadastro sem espera:** ela cadastra um produto novo com descrição e fotos, sai para fazer outra coisa e recebe um aviso no iPhone quando a curadoria da IA fica pronta.
- **Caminho claro:** na Curadoria do Estúdio ela vê cada gravação como Curadoria → Gravação → Edição → Revisão, e um toque leva ao próximo passo.

## Não é objetivo

- Curadoria profunda automática (continua sendo o Victor, à mão).
- Catálogo de produtos para descobrir ou comprar (o "pedi/quero" das amostras do protótipo).
- Mudar a tela da curadoria em si (ganchos, módulos e CTAs), a gravação, a revisão ou o Acervo, além do que está descrito aqui.

## Anti-objetivos

- **Tela parada esperando a IA:** ela não pode ficar presa esperando, nem perder a curadoria se fechar o app no meio da geração.
- **Produto cadastrado duas vezes:** se ela tocar duas vezes no botão, ou se a geração for tentada de novo, não pode aparecer produto nem roteiro em dobro.
- **Lista lenta:** a Curadoria e a aba Produtos não podem ficar lentas com centenas de sessões; a caixa da Curadoria carrega aos poucos.

## Abordagens (decisão de como fazer: minha, com aval do Victor ao rascunho)

- **Escolhida: a IA roda na Vercel, depois da resposta.** A rota de criar o produto devolve na hora e agenda a geração com `after()` do Next 16. O estado fica no produto (`dados.curadoria_ia`: `montando` | `pronta` | `falhou`, com hora). No fim, o aviso vai pelo web push que o app já tem. Assim não depende do Mac, a tela não espera, e o que já existe é reaproveitado (rota de IA, `chamarClaude`, `gravarRoteiro`, push).
- **Descartada: colocar a geração na fila do worker.** Ficaria parada sempre que o Mac estivesse desligado.
- **Descartada: manter a geração na tela, só com uma mensagem melhor.** Ela continuaria presa esperando, que é justamente o que ela pediu para acabar.

## Como funciona

### Navegação e nomes
- A barra de baixo fica: **Estúdio · Produtos · Agenda · Acervo · Mais** (Victor, opção A). Produtos usa a rota `/app/produtos`.
- No topo do Estúdio, "Programar" sai e entra **"Produtos"** (leva à aba); "+ Compromisso" continua.
- **"Preparação" passa a "Curadoria" no texto das telas** (sessão, agenda, Estúdio, Acervo, avisos):
  - "Preparar" → "Iniciar curadoria"; "Continuar a preparação" → "Continuar curadoria".
  - Nomes internos no código e no banco (`preparando` etc.) não mudam.
  - "★ curadoria" no topo da sessão vira "★ curadoria profunda".

### Etapa de uma gravação e de um produto
- **Etapa da gravação (sessão)**, a partir do status e dos vídeos:
  - **Curadoria:** preparando ou pronto.
  - **Gravação:** gravando ou bruto.
  - **Edição:** gravado, sem vídeo dela na edição atual.
  - **Revisão:** gravado com vídeos, validando ou validado com vídeo pendente.
  - **Finalizado (Victor, 05/12):** revisão concluída (nenhum vídeo pendente), tenha postado ou não. Mostra o placar: **"30 produzidos · 28 aprovados · 25 postados · faltam postar 3"**.
- **Etapa do produto:** a da sessão mais recente que não seja teste. Sem sessão: **"Sem curadoria"** se não há roteiro, **"Para gravar"** se já há.

### Aba Produtos (`/app/produtos`)
- Título, botão no canto para alternar **lista / grade** (a escolha fica lembrada no aparelho), busca por nome, botão **"+ Novo"**.
- Grade com 2 colunas no celular, 3 no tablet e 4 na tela grande. Cada cartão mostra foto, nome, nicho e um selo com a etapa e a contagem ("Para revisar · 30", "Finalizado · faltam postar 3").
- Lista: uma linha por produto, com miniatura, nome, nicho, um resumo ("gravada 03/12 · 1 edição") e o selo da etapa.
- Filtros por etapa: **Todos · Sem curadoria · Para gravar · Em edição · Para revisar · Finalizados**. Esconde produtos de teste, como o Estúdio já faz.
- Produtos que aparecem: os da creator que ela marcou como "tenho" (amostra) ou que têm alguma sessão. Os sem curadoria também, com o selo cinza.

### Página do produto (`/app/produtos/[id]`)
- **Cabeçalho:** foto, nome, nicho, "desde dd/mm".
- **Marcas:** ✓ Tenho, ✓ Gravado, e "editar" (nome e nicho).
- **Placar do produto** (soma das edições): produzidos · aprovados · postados · faltam postar.
- **Faixa da etapa:** Curadoria → Gravação → Edição → Revisão, com as etapas já feitas, a atual e as próximas.
- **Curadoria:**
  - resumo ("16 ganchos · 15 módulos · 6 CTAs · montada pela IA / por você / de um produto parecido") e botão **Abrir**, que leva à curadoria da sessão aberta ou começa uma;
  - **"Ideias da IA"**, que são as dicas que a IA escreve junto com o roteiro (`contexto`). É isso que ela chamou de brainstorm.
  - Durante a geração, o aviso "Seu Staffy está montando a curadoria do zero pra você…". Se a geração falhar: **"Tentar de novo com a IA"** e **"Fazer eu mesma"**.
- **Brutos:** os enviados de todas as sessões do produto, com nome, duração, data e **▶ Ver**. **"Mandar para edição"** aparece quando a sessão está em bruto, e passa pela escolha PRO / PRO MAX da 08c.
- **Edições:** uma linha por edição (job com vídeos), com nome **"Sessão N do <produto>"** + " · PRO MAX" quando for o caso, data de envio, total de vídeos e quantos revisados. O botão é **Revisar** (sessão com `?edicao=`) ou **Ver** (Acervo › Editados). A lixeira não aparece.
- **Textos:** abre o Acervo › Editados filtrado pelo produto (ou pela sessão), onde ela já edita headline, legenda e hashtags.

### Produto novo
- Abre de **"+ Novo"** na aba Produtos e de "Produto novo" na agenda (o mesmo formulário).
- **Campos:**
  - nome;
  - nicho (Moda, Beleza, Fitness, Casa, Livros, Outro — Victor, 05/12: a Devocional é Livros);
  - produto parecido (opcional);
  - **"Descreva o produto"**, só quando não há parecido, com exemplo em cinza: "Ex.: calça pantalona de alfaiataria, cintura alta com elástico atrás, tecido que não amassa, cores preta, bege e marrom, veste do 36 ao 46, R$ 89 no TikTok Shop.";
  - **fotos (opcional, até 3).**
- **Botões:**
  - Com parecido: **"Criar e copiar a curadoria"**, que é o comportamento de hoje.
  - Sem parecido: **"Criar e montar a curadoria com a IA"** (cria e agenda a IA em segundo plano) e **"Criar e fazer a curadoria eu mesma"** (cria com o roteiro do banco do nicho, para ela preencher).
  - Depois de criar, vai para a página do produto.
- **Fotos:**
  - o app reduz no aparelho (lado maior 1600 px, JPEG) antes de subir;
  - ficam no R2 em `c/<creator>/produtos/<produto>/<n>.jpg`;
  - a 1ª vira a foto do produto (hoje a foto vem de um vídeo, e essa continua valendo quando não há foto enviada);
  - vão para a IA junto com a descrição.
- **Geração em segundo plano:**
  - Marca `dados.curadoria_ia = {estado: "montando", desde}` e roda depois da resposta (`maxDuration` da rota em 120 s).
  - Sucesso: grava o roteiro (origem `ia`), muda para `pronta` e manda o push **"A curadoria da <produto> está pronta ✨"**, que abre a página do produto.
  - Falha (Claude, tempo ou erro): `falhou` com o motivo no log da Vercel e push **"Não consegui montar a curadoria da <produto>. Toque para tentar de novo ou fazer você mesma."**.
  - Se a geração ficar `montando` por mais de 5 min, a página trata como falha (a função caiu).
  - "Tentar de novo" só começa se não estiver `montando`, para não gerar duas vezes.
  - Não usa o "limite por hora" de pedidos de IA de outro jeito; conta como hoje (1 pedido de roteiro).
- O prompt do roteiro ganha a descrição dela e as fotos. A regra de hoje continua: quando não souber um dado, usar [colchetes].

### Curadoria no Estúdio (o antigo Histórico)
- O cartão passa a se chamar **Curadoria**. No topo, a faixa com a contagem por etapa (Curadoria · Gravação · Edição · Revisão).
- **Filtros:** **Andando** (padrão: tudo que não está Finalizado) · Curadoria · Gravação · Edição · Revisão · Finalizados · Todos. O "Mostrar sessões de teste" continua.
- **Caixa com uns 7 itens visíveis e rolagem própria.** Carrega 20 sessões por vez e busca mais ao chegar perto do fim. A contagem por etapa vem do servidor.
- Cada linha mostra o produto, a data, um resumo da etapa ("4 de 16 ganchos", "bruto enviado", "30 vídeos · 0 revisados", e no Finalizado o placar "30 · 28 aprov. · 25 post. · faltam 3") e o selo da etapa.
- **Tocar abre uma folha** com o nome, a data, a faixa da etapa, o botão do próximo passo e **"Ver produto"**. O botão do próximo passo, por etapa:
  - Curadoria: "Continuar curadoria".
  - Gravação: "Gravar" ou "Enviar o bruto".
  - Edição: "Ver andamento da edição".
  - Revisão: "Revisar".
  - Finalizado: "Postar" (se faltar postar) ou "Ver vídeos".

## Restrições

- Mesmo app, mesmo design system e mesmas regras de acesso (RLS por creator; a mentora só lê; o operador vê tudo da creator).
- Segredos só na Vercel. As fotos ficam no R2 com o mesmo controle de acesso das capas (rota `/api/media` com o cliente dela).
- Componentes até 350 linhas (lint). O texto das telas segue o tom do app.
- Funciona no iPhone instalado na Tela de Início (PWA); o push depende da permissão de aviso que ela já deu.

## Chamadas minhas (depois da leitura do construtor)

- **Curadoria é do produto, a sessão leva uma cópia** (como hoje: tabela `roteiros` por produto; ao criar a sessão o roteiro é copiado para ela). Criar produto **não** cria sessão. A IA em segundo plano grava em `roteiros`. "Abrir" a curadoria vai para a sessão do produto que está na etapa Curadoria; se não houver, começa uma (o fluxo "Iniciar curadoria" de hoje).
- **Etapa da sessão, regra única (toda sessão cai em exatamente uma):** preparando/pronto → Curadoria; gravando/bruto → Gravação; gravado sem vídeo da edição atual (a última edição com vídeo, como no Acervo) ou com edição andando → Edição; tem vídeo pendente → Revisão; senão → **Finalizado** (Victor: independe de ter postado; o placar mostra o que falta postar).
- **Filtros de produto × etapa:** Sem curadoria = sem roteiro e sem sessão; Para gravar = roteiro sem sessão, ou última sessão em Curadoria/Gravação; Em edição = Edição; Para revisar = Revisão; Finalizados = Finalizado (Victor confirmou Em edição e Para revisar).
- **Módulo de tamanhos só onde faz sentido:** hoje todo nicho menos Beleza ganha o módulo obrigatório de tamanhos; passa a ser só **Moda e Fitness** (livro, casa, outro não têm tamanho). Exemplos do banco de ganchos de nichos novos: usa os de Moda como estrutura, como hoje.
- **Devocional Mulheres:** correção de dado em prod — nicho para Livros e tirar o módulo de tamanhos obrigatório do roteiro dela (comando para o Victor rodar).
- **"Tenho":** a marca já existe (`amostras.status = 'tenho'`) e o cadastro de produto já cria a amostra "tenho"; produto sem sessão aparece.
- **A IA nunca sobrescreve curadoria existente:** "Tentar de novo com a IA" só aparece quando não há roteiro (a geração falhou e ela não escolheu "Fazer eu mesma"); a rota de IA já não gera quando o produto tem roteiro.
- **Push vai para quem recebe os avisos da creator hoje** (os aparelhos inscritos dela e do operador), igual aos avisos de edição pronta.

## O que fica para quem constrói

- Consultas e índices para a lista paginada da Curadoria e a contagem por etapa (função no banco ou view).
- Layout fino (espaçamentos, ícones da barra) dentro do design system; o rascunho de 05/12 (`produtos-mockups.html`) é a referência aprovada.
- Como guardar a preferência lista/grade (localStorage com fallback).
- O que mostrar em "Ver" de uma edição sem nada a revisar.
