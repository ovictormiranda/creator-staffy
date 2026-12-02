# Creator Staffy — plano 07b1: Estúdio (tela Hoje) e agenda da rotina

Data: 02/12/2026 · Autor: Victor (com o Claude, sessão de brainstorming) · Status: rascunho para aprovação (revisão do construtor feita)

## 1. Intenção

O Estúdio do protótipo é uma "folha de caderno": agenda, vídeo avulso, "Meus produtos" e histórico um embaixo do outro, sem hierarquia. A Vanessa não usa agenda nenhuma hoje, e esse é o calcanhar de aquiles dela. O 07b1 reconstrói a tela inicial com o design system e uma organização pensada, e cria **uma agenda da rotina inteira** (gravações, lives, treino, estudo, trabalho fora, casa), no estilo do Google Agenda. Ela organiza o trabalho e a vida no mesmo lugar, e esses dados servem depois para ajudar a encaixar o TikTok na rotina dela (sugerir mais ou menos conteúdo em certos momentos, tempo dedicado a lives etc.).

Referência visual aprovada: artifact "Estúdio: esboços" (https://claude.ai/artifact/FCCrFuM9YD6NygTP35RPjM). Escolha: **direção A na tela inicial ("Hoje") e a agenda completa da direção B na aba "Agenda"**.

O plano 07 foi dividido: **07b1** (este) e **07b2** (preparação, roteiro e ✨ IA). Os seguintes seguem a ordem do roteiro: 07c, 07d, 07e, 07f, 07g.

## 2. Metas, não metas e antimetas

**Metas**
- Tela **Hoje** (`/app`), na ordem: título do dia ("**Terça,** 2 de dezembro") com a **frase do dia** logo abaixo; painel "Seu dia" (compromissos de hoje em ordem de horário, o atual em destaque acid); cartões "Esta semana" (gravações programadas × feitas por dia) e "Para revisar" (vídeos pendentes); **Meus produtos** em cards com foto e números, rolando para o lado; **Histórico** com filtro Todos / Gravados / Postados. Botões "Programar" e "+ Compromisso".
- Aba **Agenda** (`/app/agenda`): visões **Dia, Semana e Mês**, compromissos coloridos por tipo, adiados/cancelados riscados, navegação para a frente e para trás, "Hoje".
- **Compromissos** de qualquer tipo: Gravação (ligada a um produto), Live, Treino, Estudo, Trabalho, Casa, Outro. Com horário (início e fim) ou dia inteiro. **Recorrentes** (não repete, todo dia, toda semana em dias escolhidos, todo mês, personalizado) ou esporádicos. Editar e apagar "só este", "este e os próximos" ou "todos".
- Depois do horário, ela marca **Aconteceu / Adiei / Cancelei** em cada ocorrência. "Adiei" pergunta para quando e cria a nova ocorrência.
- **Avisos no celular por compromisso, desligados por padrão**: ela liga na criação ou depois, tocando no compromisso, e escolhe a antecedência (na hora, 5, 15, 30 min, 1 h, 1 dia; padrão 15 min).
- **Link de assinatura (.ics)** para ver a agenda do app no Google Agenda ou no iPhone (só de ida).
- **Frase do dia**: uma linha abaixo do título, sem rótulos; ao tocar, abre um quadro por cima com a frase inteira e um texto curto de aplicação na vida dela.
- Navegação do app: Estúdio, Agenda, Vídeos, Mais (TabBar no celular, NavSidebar no iPad/desktop). Vídeos e Mais mostram "em breve" até os planos deles.

**Não metas**
- Preparação da sessão, roteiro e ✨ IA nos roteiros (07b2). "Programar" uma gravação aqui cria o compromisso com o produto; abrir a preparação vem no 07b2.
- Telas de envio (07c), revisão e arquivo (07d), placar e lixeira (07e).
- Sincronizar nos dois sentidos com Google ou iCloud (plano futuro).
- Sugestões automáticas de rotina e análise do tempo (plano futuro; o 07b1 só registra os dados).
- Enviar foto própria do produto (por enquanto, a foto é uma capa dos vídeos dela).

**Antimetas**
- Aviso que ela não pediu, ou aviso repetido.
- Compromisso que aparece no dia ou horário errado por causa de fuso ou horário de verão.
- Ela ver compromisso ou dado de outra creator; o link .ics revelar a agenda para quem não tem o link.
- A tela inicial voltar a ser uma lista solta sem hierarquia.
- Frase atribuída a pessoa famosa de forma inventada, ou versículo com texto errado.

## 3. Restrições

- Mesma base dos planos anteriores: Next.js 16 no Vercel (gru1), Supabase com RLS por creator (ler: membros; escrever: dona e operador; mentora só lê), design system `app/src/design-system` (tokens, um destaque acid por tela, alvos de 44 px, celular/iPad/desktop) e `DESIGN.md`.
- Fuso: `America/Sao_Paulo`. Datas guardadas com fuso; repetição calculada no fuso da creator.
- Orçamento: até R$ 500/mês. Vercel Hobby (cron só diário), Supabase grátis.
- Até a virada (plano 10), a Vanessa usa o protótipo; testes do 07b1 rodam no staging. **Compromissos são uma tabela nova, que a reimportação não toca**: depois que o 07b1 estiver em prod, ela já pode usar a agenda de verdade.
- Segredos só no Vercel e em `_secrets/credentials.env`.
- Na implementação, usar o Taste Skill (`npx skills add Leonxlnx/taste-skill`, MIT) para conferir as telas em celular, iPad e desktop e corrigir até ficarem limpas; o design system é a referência visual.

## 4. Abordagens (escolhidas pelo Victor em 02/12)

1. **Repetição**: regra no padrão iCalendar (RRULE) com exceções guardadas à parte (ocorrência movida, cancelada, com status), expandida na hora de mostrar. *Rejeitado:* uma linha por ocorrência (editar "este e os próximos" fica confuso, sujeira cresce, sincronização futura fica difícil).
2. **Calendários externos**: a agenda do app é a principal; feed .ics por assinatura neste plano (Google e iPhone leem). *Adiado:* sincronização nos dois sentidos (OAuth e revisão do Google, senha de app do iCloud).
3. **Avisos**: push do próprio app (PWA). Disparo a cada minuto pelo Supabase (`pg_cron` + `pg_net`) chamando uma rota do app protegida por segredo, porque o Vercel Hobby só agenda uma vez por dia. No iPhone, ela adiciona o app à tela de início (iOS 16.4+) e permite as notificações uma vez. *Rejeitado:* só guardar a escolha e entregar no plano 09 (ela ficaria sem aviso até lá).

## 5. Como funciona (decidido)

**Dados novos** (migração; RLS e privilégios como as outras tabelas da creator):
- `compromissos`: creator, tipo, título, produto (opcional; obrigatório em Gravação), início, fim (ou dia inteiro + data), fuso, regra de repetição (RRULE, nula = não repete), aviso (ligado, minutos antes), observação, criado por, datas de controle, exclusão lógica.
- `compromisso_ocorrencias`: exceções e estado por ocorrência (compromisso, início original da ocorrência, novo início/fim se movida, status `aconteceu` | `adiado` | `cancelado`, marcado em, ligação com a ocorrência nova quando adiada).
- `avisos_push`: inscrições de push por aparelho (usuário, creator, endpoint, chaves, aparelho, criada em, última falha).
- `avisos_enviados`: o que já foi avisado (compromisso + início da ocorrência), para nunca repetir.
- `frases_do_dia`: creator, dia, tipo (`motivacional` | `inspiracional` | `versiculo`), texto, referência (só versículo), aplicação.
- `agenda_feed`: token secreto por usuário e creator (trocável), para o link .ics.

**Gravações antigas**: a tabela `agenda` (importada do protótipo, itens por dia sem horário) aparece na agenda como gravações do dia **sem horário**, só para leitura, e conta em "Esta semana". Programar daqui em diante cria `compromissos` do tipo Gravação.

**Avisos**: `pg_cron` a cada minuto chama `/api/avisos/disparar` (Bearer com segredo próprio). A rota acha as ocorrências com aviso ligado cujo horário de aviso caiu no último minuto (com tolerância de alguns minutos para atraso do disparo), registra em `avisos_enviados` antes de mandar, e envia por Web Push (chaves VAPID no servidor). Inscrição que o navegador recusa (404/410) é desativada. Exige manifest, ícones e service worker (o app vira PWA instalável); uma tela curta ensina a adicionar à tela de início no iPhone.

**Feed .ics**: `/api/agenda/<token>.ics` com os compromissos (RRULE, EXDATE e ocorrências movidas), sem dados de outros módulos. O link fica em Mais → Agenda, com "copiar" e "trocar link".

**Frase do dia**: gerada pelo servidor (Anthropic, chave no Vercel) na primeira abertura do dia e guardada; o resto do dia lê a guardada. Alterna os tipos. Versículos de tradução em domínio público (Almeida antiga), sempre com referência; frases motivacionais sem autor. A aplicação conversa com a vida de creator (gravação, constância, rotina). Se a IA falhar, usa uma lista fixa curta escrita no código. O prompt é fixo no servidor (o app não manda texto livre).

**Meus produtos**: produtos com amostra "tenho" ou com alguma sessão. Card com foto (capa do vídeo aprovado mais recente daquele produto, por `/api/media/capa/<id>`; sem vídeo, um fundo neutro com o nome) e números: sessões, vídeos, aprovados, postados. Tocar abre um resumo do produto com "Programar gravação". "Trocar foto" escolhe outra capa dos vídeos dela.

**Histórico**: sessões (sem as de teste, com opção de mostrar), mais recentes primeiro. Filtros: Todos; Gravados (sessão gravada ou adiante); Postados (pelo menos um vídeo com `postado_em`). Cada linha: produto, data, vídeos, aprovados, postados. Tocar abre um resumo (a tela completa da sessão vem no 07b2/07d).

## 6. Privacidade da rotina (decidido pelo Victor em 02/12)

- Gravações e lives: visíveis para todos os membros da creator (a equipe precisa para ajudar).
- Treino, estudo, trabalho, casa e outro: **visíveis só para quem criou** por padrão; ela pode marcar "mostrar para a equipe" em cada compromisso. A regra fica no banco (RLS), não só na tela: coluna `visibilidade` (`equipe` | `so_eu`), com padrão pelo tipo.
- Avisos: só para quem criou o compromisso (inscrições de push são por usuário).
- O feed .ics é por usuário (token de quem o gerou) e só traz o que essa pessoa pode ver.
- A frase do dia é por creator e por dia (a mesma para quem abrir).

## 7. Decisões do Claude depois da revisão do construtor (o Victor pode corrigir)

- **Gravação ↔ sessão**: `compromissos` tem `sessao_id` opcional (ligação com `sessoes`); o 07b2 preenche quando ela abre a preparação. Gravação "feita" = ocorrência marcada "Aconteceu" **ou** sessão ligada com status em `bruto`, `gravado`, `validando`, `validado` (a mesma regra `FEITO` do protótipo). Itens antigos da `agenda`: feitos pela mesma regra, olhando a sessão mais recente do item.
- **Ordem dos status de sessão** (do protótipo): `preparando` → `pronto` → `gravando` → `bruto` → `gravado` → `validando` → `validado`. Filtro "Gravados" = `bruto` em diante.
- **Versículos**: o texto nunca vem da IA. Uma lista curada de versículos da Almeida em domínio público (texto e referência conferidos, guardada no código) é a única fonte; a IA só escolhe um da lista que ainda não saiu e escreve a aplicação. Frases motivacionais e inspiracionais são escritas pela IA, sem autor.
- **Agenda antiga + nova**: itens antigos aparecem só para leitura; se existir Gravação nova do mesmo produto no mesmo dia, o item antigo some da tela e da contagem (sem duplicar). Até a virada, as gravações continuam sendo programadas no protótipo; no app novo a agenda serve para a rotina.
- **"Adiei"**: a ocorrência fica no lugar original, riscada como "adiado", e a nova data vira uma exceção da mesma série (no .ics, `RECURRENCE-ID`). "Editar todos" não mexe em ocorrências já marcadas.
- **.ics** sem alarmes (os avisos vêm do app, sem duplicar). Fuso único `America/Sao_Paulo`. "Trocar foto" guarda a capa escolhida em `produtos.dados`. Sessões de teste usam o `is_teste` existente.

## 8. O que fica para o construtor

Componentes e rotas exatos, biblioteca de RRULE e de Web Push (versões exatas, pequenas), forma de buscar os dados da tela Hoje com poucas idas ao banco, cores por tipo dentro dos tokens (acid só no "agora"), textos da tela de instalação do PWA, lista fixa de frases de reserva, limites de uso da geração da frase.
