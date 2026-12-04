# Creator Staffy — plano 08c: Edição PRO e Edição PRO MAX

## Por quê

Nos primeiros dias de produção (03–04/12), a edição pelo app saiu pior do que a feita na sessão do protótipo: vídeo faltando, corte ruim, cenários trocados com "mesmo cenário" pedido (regata). A diferença não é bug isolado, é de processo. A sessão do protótipo roda os mesmos scripts **e um Claude confere e conserta à mão entre um e outro** (PROCESSAMENTO.md, 01/12 e 04/12): separa cenários por tempo olhando o vídeo, inclui ganchos visuais com pausa longa, retranscreve trecho que o Whisper perdeu, descarta a versão gaguejada, acerta sílaba cortada. Leva 50–80 min e fica ótima. O worker do 08a roda só os scripts com 5 perguntas pontuais ao Claude (15–30 min) e erra exatamente nesses casos.

Decisão do Victor (04/12): a creator escolhe o nível ao mandar para edição — **Edição PRO** (rápida) ou **Edição PRO MAX** (como o protótipo, mais demorada). Pensando em produto, os níveis depois viram parte da assinatura.

## O que é sucesso

- Na tela de "Mandar para edição" ela escolhe PRO ou PRO MAX, vendo quanto tempo cada uma leva.
- **PRO MAX** entrega a mesma qualidade da sessão do protótipo nas gravações de referência (Clea, vestido longo, pijama, regata).
- **PRO** não troca mais cenário quando ela pediu "mesmo cenário", não perde gancho visual nem módulo que o Whisper não ouviu, e fica com a versão limpa quando ela repete uma fala.
- O custo de cada edição fica registrado no pedido; PRO MAX nunca passa do teto por edição.

## Não é objetivo

- Cobrança, planos de assinatura ou travar nível por plano (os dois ficam liberados; o campo do nível já fica pronto para isso).
- Tirar o worker do Mac (vai acontecer antes do lançamento; aqui só não se cria nada que dependa do Mac — ver Restrições).
- Mudar a revisão, os textos ou o Acervo além de mostrar o nível da edição.

## Anti-objetivos

- PRO MAX ficar "pendurado" (agente em laço) gastando sem limite.
- O agente sair da pasta de trabalho do pedido, mexer no bruto original, ou publicar sem as conferências do 08a.
- Ela não entender a diferença entre os dois e escolher no escuro.

## Abordagens

- **Escolhida (Victor, 04/12):** dois níveis no mesmo worker e no mesmo pedido de edição (`jobs.nivel`).
  - **PRO** = pipeline do 08a + **cenário pelo ponto de virada no tempo** + **Claude revisor** antes de montar.
  - **PRO MAX** = **Claude agente** (Claude Agent SDK pela API da Anthropic) com os scripts e as regras do protótipo, trabalhando caso a caso numa pasta isolada; no fim entrega vídeos e textos no mesmo formato do `publicar-pasta` e o worker publica pelo caminho de sempre (conferências + `publicar_videos`).
- Descartada: só mais regras no worker (sempre falta o próximo caso).
- Descartada: Claude Code do plano do Victor rodando no Mac (Victor: API sem dúvida; o produto não pode depender do Mac).

## Como funciona

### Para ela (app)
- "Mandar para edição" abre a escolha, com PRO pré-selecionada:
  - **Edição PRO** — "Pronta em ~20–40 min. Cortes e montagem automáticos, com uma revisão da IA antes de montar."
  - **Edição PRO MAX** — "Pronta em ~1 h. A IA edita trecho a trecho, como um editor, e confere cada vídeo."
- O tempo mostrado é a estimativa pelo tamanho do bruto (PRO: a do 08a; PRO MAX: ~8 min por minuto de bruto, mínimo 40 min — a calibrar com as primeiras edições).
- O nível aparece na barra de progresso, nos Brutos ("Em edição · PRO MAX · 35%") e no grupo de Editados ("Edição 2 · PRO MAX").
- "Editar de novo" também pergunta o nível (padrão: o da edição anterior).

### Banco
- `jobs.nivel text NOT NULL DEFAULT 'pro' CHECK (nivel IN ('pro','pro_max'))`; `mandar_para_edicao` e `reeditar_sessao` recebem o nível.
- `jobs.custo_ia_usd` (já existe) passa a somar também o agente (e o revisor do PRO); teto por edição em configuração do worker.
- **Aviso mensal (Victor, 04/12):** quando a soma de `custo_ia_usd` do mês passar de um limite configurável (padrão equivalente a R$ 300), o Victor recebe aviso (log do worker + aviso no painel do operador). Ela nunca é bloqueada por isso.

### PRO (worker)
1. **Cenário por tempo:** ela grava um cenário inteiro e depois o outro. Com N cenários (sem "CENÁRIO" falado), procurar os N−1 pontos de virada no tempo que melhor separam a imagem (assinatura de cor/textura dos quadros, em ordem), em vez de agrupar trecho a trecho. "Mesmo cenário" nunca mistura vídeos de cenários diferentes.
2. **Claude revisor** (uma chamada, depois de segmentar e antes de planejar): recebe a lista de itens (tipo, cenário, início/fim, texto), as frases da transcrição com tempos (incluindo o que ficou de fora dos itens) e as folhas de contato por cenário. Devolve a lista corrigida:
   - gancho/módulo que ficou de fora por pausa longa (gancho visual) → entra;
   - duas versões da mesma fala → fica a limpa (sem gagueira, completa);
   - trecho com fala que o Whisper não transcreveu (buraco com voz) → marcado para retranscrever isolado (`tr.py` do protótipo: trecho curto com o modelo grande) e entra;
   - cenário de um item corrigido se estiver claramente errado;
   - assunto falado em dois módulos seguidos (ex.: tamanhos — "visto 42, peguei P…" + "Mas ela veste do P ao G", regata 04/12) → vira um item só, com o anexo colado logo depois;
   - tipo do módulo marcado errado pelo plano (ex.: "pega uma numeração maior" lido como tamanhos) → corrigido;
   - módulo que repete o assunto do gancho do mesmo vídeo → sinalizado para o plano trocar (a regata precisou de 6 trocas);
   - mesma fala regravada nos dois cenários → mesmo assunto (`grp`), nunca duas vezes no vídeo (blusa 04/12);
   - gancho e CTA que citam a mesma loja → mesmo assunto, não entram juntos (blusa 04/12);
   - nunca inventa trecho nem muda a ordem da fala dentro de um item.
   Resposta validada (só ids e tempos que existem, dentro do bruto); se falhar, segue com a lista original e anota no log (não derruba o pedido).
3. Daí em diante, igual ao 08a/08b, com uma conferência a mais em cada trecho cortado (vale para os dois níveis): nº de amostras de áudio × duração do vídeo. Na regata, um pacote de áudio sobreposto do iPhone fez o 1º gancho sair com 26 s de áudio em 18,7 s de vídeo (desalinho até 250 ms nos vídeos 1–2); se a conferência acusar, o trecho é recortado sem reamostragem assíncrona.
4. **Guardar o plano:** antes de apagar a pasta do pedido (`limpar`), o worker guarda os `.json` de decisão (itens, plano, respostas do Claude, log) em `trabalho/_planos/<job>/`, por 30 dias. Hoje eles somem ao publicar, o que impediu comparar a edição do app com a do protótipo na regata.

### PRO MAX (worker + agente)
- O worker baixa o bruto e transcreve (como hoje) e então entrega a um **agente** (Claude Agent SDK, modelo forte da API) uma pasta de trabalho só daquele pedido com:
  - bruto(s), transcrição, quadros;
  - as ferramentas do protótipo empacotadas no worker (cópias versionadas de `tr.py`, `seg.py`, `tight.py`, `plan.py`, `clips.py`, `build.py` v4, `sync.py`, `lagchk.py`, `ver.py`, `cenario_img.py`, `posts.py` — porte, `creatoros/` segue só leitura);
  - as regras: `PROCESSAMENTO.md` (vigente) + configuração da sessão (modo, corpo, nvid, cenários, roteiro, produto, aprendizados dela: edições e reprovações).
- O agente só usa: shell restrito à pasta do pedido (ffmpeg, python e as ferramentas acima), leitura de imagens e arquivos da pasta. Sem rede além da API; sem acesso ao R2 nem ao banco.
- Entrega obrigatória: `entrega/import.json` (formato do `publicar-pasta`: n, arquivo, nome, duracao_s, fala, headline/legenda/hashtags) + os `.mp4` + `capas/`.
- O worker então roda **as conferências do 08a** (sync, desvio, folha de contato) em cada vídeo entregue e publica com `publicar_videos` (barrados escondidos dela como no 08b). Progresso: etapas "editando com a IA" (o agente informa avanço por um arquivo de status) → conferir → publicar.
- **Limites:** teto de custo por edição (US$ 5, configurável), teto de tempo (padrão 2 h) e de turnos; estourou → para, publica o que já foi entregue e conferido, e o pedido vai para "precisa de ajuda" com o motivo. Retomar após o Mac dormir: o agente recomeça a partir do que já está na pasta (as ferramentas são idempotentes).

## Restrições

- Mesmas do 08a/08b (segredos só no `credentials.env`/Vercel, bruto nunca alterado, saída 1080x1920 HEVC −14 LUFS, Claude só pela API com JSON validado nos pontos de decisão).
- **Independente do Mac:** nada do 08c pode depender de caminho, app ou serviço do Mac (o agente roda na pasta de trabalho do worker; as ferramentas são do pacote do worker). Quando o worker for para a nuvem, PRO MAX vai junto.
- Orçamento: até R$ 500/mês no total; o custo de cada edição fica no pedido e aparece nos Detalhes técnicos.
- O worker continua processando um pedido por vez.

## Chamadas minhas (depois da leitura do construtor)

- **Portabilidade das ferramentas:** conferido — os scripts do protótipo usam `libx265` e `faster_whisper`, sem encoder nem aceleração do Mac e sem caminho `/Users`. "Porte" = copiar para o pacote do worker, trocar caminhos fixos por argumentos e travar versões. Os tempos estimados são calibrados nas primeiras edições reais.
- **Como medir "mesma qualidade":** as gravações de referência que já têm edição do protótipo (pijama em `videos-edited/2026-12-03`, regata quando terminar, e as antigas) rodam em PRO e PRO MAX; o Victor compara lado a lado. Além disso, checagens objetivas por gravação: nenhum módulo do roteiro faltando, nenhum vídeo misturando cenário com "mesmo cenário", nenhuma fala repetida/gaguejada, conferências do 08a todas verdes. Passa = Victor aprova a comparação + checagens verdes.
- **Isolamento do agente agora:** regras de permissão e hooks do Agent SDK (só comandos da lista, só caminhos dentro da pasta do pedido, sem rede além da API). Contêiner fica para quando o worker for para a nuvem (lá o worker inteiro já roda isolado).
- **PRO MAX que para no limite:** os vídeos já entregues e conferidos são publicados como uma edição normal (aparecem nos Editados) e o pedido fica em "precisa de ajuda" com o motivo. A pasta do pedido fica guardada; "Tentar de novo" (08b) retoma de onde parou em vez de começar do zero.
- **Regras do agente:** o PROCESSAMENTO.md foi escrito para o chat (tem "Victor chama o Claude", AirDrop, "perguntar antes de fazer", arquivar). O construtor escreve `REGRAS_AGENTE.md` derivado dele — só as regras de edição; onde o original manda perguntar, o agente segue o padrão da configuração da sessão e anota no log. O Victor aprova esse arquivo na revisão do plano.

## O que fica para quem constrói

- Prompt e formato exato do revisor do PRO; como recortar a transcrição para caber.
- Algoritmo do ponto de virada (programação dinâmica sobre a sequência de assinaturas, ou varredura de 1 corte para 2 cenários).
- Como empacotar as ferramentas do protótipo no worker e o prompt do agente.
- Modelo exato do agente e do revisor (dentro dos da API) e calibragem dos tempos estimados mostrados a ela.
- Layout da escolha do nível na tela.
