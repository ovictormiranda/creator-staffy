# Creator Staffy — plano 07c2: gravar pelo app (câmera com o roteiro por cima)

Data: 02/12/2026 · Autor: Victor (com o Claude, sessão de brainstorming) · Status: rascunho para aprovação
Telas de referência: artifact "07c2 · tela de gravação" (https://claude.ai/artifact/R9G6QJ3UmozTfr4BpUeDbQ)

## 1. Intenção

Hoje a Vanessa grava na câmera frontal do iPhone olhando o roteiro no iPad, decora cada frase e grava um vídeo longo, falando "GANCHO", "DE NOVO" e "ESSA É A BOA" para quem edita achar os pedaços. O jeito 1 deixa ela gravar só com o celular: a câmera frontal abre dentro do app, em tela cheia, ela se vendo, com a melhor qualidade que o aparelho der, e um bloco com o roteiro por cima. Cada take vira um arquivo já marcado (cenário, parte, take, tentativa) que sobe sozinho enquanto ela segue gravando. Assim ela dispensa o iPad e o editor recebe os takes separados.

O jeito 3 (roteiro em outra tela, 07c1) continua igual e ela escolhe na hora. O 07c3 (app Câmera com janelinha flutuante) foi cancelado em 02/12, porque no iPhone a janelinha some assim que o app Câmera abre. O 07c0 (teste do aparelho) vai para a produção junto com este plano. No iPhone do Victor, a câmera frontal deu 4K a 30 quadros pelo Safari.

## 2. Metas, não metas e antimetas

**Metas**
- **Escolher como gravar.** Em "Como você vai gravar?" aparecem "Gravar pelo app" (jeito 1) e "Vendo o roteiro em outra tela" (jeito 3). Quem decide o que aparece é `jeitosDeGravar` (07c0): o jeito 1 só aparece quando a checagem ao vivo mostra câmera, gravador e armazenamento no aparelho; o jeito 3 aparece sempre. A escolha vale para aquele aparelho: o iPad ou o computador, na mesma sessão, continuam vendo o roteiro para consultar. Os dois jeitos se misturam na mesma sessão (takes pelo app mais outro vídeo enviado à mão).
- **Tela de gravação.** Câmera frontal em tela cheia, retrato, imagem espelhada na prévia. O arquivo gravado não é espelhado, para que textos e logos fiquem legíveis, como no app Câmera. A câmera abre com as restrições do 07c0 (`restricoesDaCamera`) e pede taxa alta (`videoBitsPerSecond` cerca de 40 Mb/s em 4K e 16 Mb/s em 1080p); o app anota no take o que o aparelho entregou de fato. A tela fica acesa (Wake Lock) enquanto a gravação estiver aberta.
- **Bloco do roteiro, flutuante.** Ela segura e arrasta o bloco para onde quiser. A posição fica guardada no aparelho e começa no alto, perto da lente. O bloco mostra onde ela está ("Cenário 1 · Gancho · G3 de 15") e tem dois modos, que ela troca no bloco e cuja escolha fica guardada no aparelho:
  - **Texto parado:** a fala e a ação do take atual, sem a headline.
  - **Teleprompter:** a fala sobe sozinha a partir do toque em gravar, com velocidade ajustável (− e +, guardada no aparelho), pausa e o trecho da vez destacado. Recomeça a cada take.
- **Navegação.** Os controles são: cenário anterior e próximo; parte (gancho, corpo, final; no vídeo único, as cenas); take anterior; próximo take. "Próximo" no último take da parte passa para a parte seguinte e, no fim do cenário, para o próximo cenário. A ordem é a do plano da preparação (`plano(sessao)`), a mesma do roteiro para consultar. Ao abrir, a gravação começa no primeiro take ainda não feito.
- **Take.** Gravar e parar no botão grande. Ao parar, abre uma folha com três saídas:
  - **"Essa é a boa":** marca a tentativa e marca o take como feito no roteiro (ação `feito`, sincronizada com os outros aparelhos).
  - **"Guardar e gravar de novo":** é também o que acontece se ela só apertar gravar outra vez.
  - **"Descartar":** apaga na hora e a tentativa não sobe.
  
  Ela pode reabrir as tentativas do take atual e trocar qual é a boa. Se nenhuma tentativa de um take estiver marcada, o editor escolhe entre as guardadas. Decisões do Claude:
  - Só dá para assistir às tentativas que ainda estão no aparelho; as já enviadas aparecem como "enviada".
  - Descartar uma tentativa já enviada a manda para a lixeira (`deleted_at`, que o app já pode atualizar). Ela deixa de contar para o editor e para o "Mandar".
  - Trocar ou tirar a boa não desfaz o "feito" do take; ela desmarca no roteiro se quiser.
- **Nada se perde.** A tentativa vai sendo gravada no armazenamento do app no próprio aparelho (abordagem A) enquanto ela grava, em pedaços de 1 s escritos no fim do arquivo. Assim a memória fica baixa, e se o app cair no meio de um take, o que já foi gravado fica no aparelho como tentativa "incompleta" (decisão do Claude: os takes são curtos, de 3 a 50 s). A fila de envio do 07c1 (`envios`) sobe os arquivos guardados um por vez, com retomada. Se o app fechar, recarregar ou perder internet, ao voltar à sessão os takes guardados aparecem e voltam para a fila. O arquivo só sai do aparelho depois de "enviado" confirmado no servidor.
- **O servidor fica sabendo na hora.** Ao parar e guardar, com internet, o app já chama `upload/iniciar`, que cria o bruto como "enviando" e com a marca do take, mesmo antes de os bytes subirem. Com isso, "Mandar para edição" de qualquer aparelho continua barrado enquanto houver take pendente (a regra do 07c1 já existe). Sem internet, o registro acontece quando ela voltar (decisão do Claude).
- **Envio enquanto grava.** A fila pausa durante a gravação de um take e anda entre os takes. Um indicador discreto mostra quantos faltam subir ("↑ enviando 2").
- **Marca de cada arquivo.** Cada bruto leva em `meta.take` os campos `{ jeito: 1, cenario, parte, k, n, tentativa, boa, largura, altura, qps, mbps, duracaoS }`. "Essa é a boa" atualiza `boa` (uma por take). O processamento do plano 08 usa isso para saber o que cortar.
- **Terminar.** "Terminei" leva à tela de envio do 07c1, que agora também lista os takes ainda no aparelho e enviando, e de lá a "Mandar para edição". "Mandar" continua exigindo que nada esteja subindo.
- **Espaço.** Antes de abrir a câmera o app confere o espaço livre e avisa se houver menos de 2 GB.
- **Teste do aparelho (ajuste do 07c0).** O rótulo do iPhone passa a usar a versão do Safari (`Version/27` → "iOS 27"), porque o Safari novo congela o sistema em 18.7 no user agent. O detalhe da lista do operador mostra textos legíveis no lugar de `nao_suportado`.
- **Brutos e espaço (decisão de 03/12, para o 07e).** Bruto nunca é apagado sozinho. Quando o espaço estiver enchendo (hoje 10 GB grátis no R2), ela recebe um aviso e aceita a exclusão de cada bruto. Ao vender, o espaço maior entra no preço da assinatura. Neste plano nada apaga sozinho.

**Não metas**
- Edição automática, cortes e legendas (plano 08), revisão (07d), regra automática da lixeira (07e).
- Câmera traseira, zoom, filtros, luz de tela.
- Gravar em segundo plano ou com a tela apagada.
- App Câmera com janelinha (07c3 cancelado).

**Antimetas**
- Perder um take gravado (app fechou, recarregou, internet caiu, pouco espaço).
- O bloco tapar o rosto sem ter como tirar dali.
- Subida em paralelo atrapalhar a gravação (travar ou cortar o vídeo).
- Ficar com câmera ou microfone ligados depois de sair da tela de gravação.
- Mandar para edição com take ainda no aparelho, sem subir.

## 3. Restrições

- Tudo o que vale para o 07c1: Next.js 16, React 19, Supabase com RLS, rotas `POST /api/<área>/<ação>` com Zod, fila `envios` e biblioteca de envio do plano 06 (partes de 64 MB, retomada). Upload direto ao R2 por URL assinada.
- A rota `upload/iniciar` passa a aceitar a etapa `gravando` (hoje só `bruto`, ou `gravado` com pedido na fila) e recebe a marca do take (`take`, validado por Zod). Quem grava o `meta` é o servidor.
- "Essa é a boa" depois de enviado: atualiza `meta` pelo app, com o UPDATE em `meta` que `authenticated` já tem nos brutos, ou por uma rota curta se o RLS pedir.
- Armazenamento no aparelho: Origin Private File System (OPFS), com `navigator.storage.persist()` pedido na primeira gravação. Sem OPFS, o jeito 1 não aparece (entra na checagem ao vivo). O jeito 1 funciona no app instalado e no Safari. No Safari, a tela de gravação mostra um aviso curto sugerindo instalar na Tela de Início, porque o iOS pode limpar o armazenamento de sites depois de dias sem uso. A fila sobe tudo antes disso, mas é uma proteção a mais (decisão do Claude).
- Câmera e microfone já liberados em `/app` (07c0).
- iPhone é o alvo; o Android funciona quando o aparelho suportar. Textos em português do Brasil.

## 4. Abordagens

Como cada take é guardado e enviado (decidido pelo Victor em 02/12: **A**):
- **A. Salvar no aparelho ao parar e subir pela fila (escolhida).** Sobrevive a app fechado e a queda de internet. Custo: limpar o aparelho depois do envio e reabrir na volta o que ficou pendente.
- **B. Guardar na memória e subir direto.** É o mais simples, mas em 4K cada take ocupa de 50 a 100 MB de memória. O iPhone recarrega o app quando falta memória, e os takes pendentes se perderiam.
- **C. Subir em pedaços enquanto grava.** Nada fica no aparelho, mas uma queda de 4G estraga o take, e os pedaços do Safari não são arquivos completos.

## 5. Desenho

**Fluxo:** Começar a gravar → "Como você vai gravar?" (jeito 1 e jeito 3) → **Gravar pelo app** → tela de gravação (etapa `gravando`, cronômetro do 07c1) → takes → "Terminei" → envio (07c1) → "Mandar para edição".

**Tela (referência: artifact, telas A, B e C):**
```
[● 0:07]                          [4K · 30]   [↑ 2]
┌─────────────── bloco (arrastável) ───────────────┐
│ Cenário 1 · Gancho · G3 de 15        [parado|tele]│
│ Gente, por que ninguém tá falando dessa saia?     │
│ gira o corpo pra câmera                           │
│ [◀ cenário ▶] [◀ parte ▶] [⏮ take] [Próximo ⏭]   │
└───────────────────────────────────────────────────┘
               (câmera frontal, espelhada)
        [Terminei]        ( ● gravar )        [tentativas]
```
Depois de parar: folha "Gancho G3 · tentativa 2", com as tentativas do take, "Essa é a boa ✓", "Guardar e gravar de novo" e "Descartar".

**Peças novas (nomes finais com quem constrói):**
- `lib/gravacao/navegacao.ts` (puro): sequência de takes do plano; anterior, próximo, troca de cenário e de parte; primeiro take não feito.
- `lib/gravacao/guarda.ts`: grava, lista, lê e apaga tentativas no OPFS, com a marca junto. Lista o que ficou pendente na volta.
- `lib/gravacao/camera.ts`: abre a câmera (07c0), grava um take com `MediaRecorder`, para, entrega o arquivo e a medição.
- `lib/gravacao/tentativas.ts` (puro): tentativas por take, regra de uma boa só, descartar.
- Tela `GravarPeloApp` (câmera, bloco arrastável, teleprompter, folha), ligada a `Preparacao` pela etapa `gravando` com o jeito escolhido neste aparelho.
- `EnvioBruto` mostra também os takes ainda no aparelho.
- `envios` ganha pausa e retomada (durante a gravação) e reenvio a partir do OPFS.

## 6. Testes

- **Unidade:** navegação (ordem, limites, vídeo único, primeiro não feito); tentativas (uma boa só, descartar, padrão "guardar"); guarda com OPFS falso (gravar, listar pendentes, apagar só depois de enviado); câmera com `MediaRecorder` falso (taxa pedida, faixas paradas ao sair).
- **Rota de upload:** `iniciar` aceita `gravando` com `take` válido e recusa `take` fora do formato.
- **Banco:** `meta.take` gravado pelo servidor; marcar a boa por quem pode escrever.
- **Tela:** escolher o jeito, gravar, folha, navegação, arrastar o bloco (posição guardada), teleprompter (começa ao gravar, velocidade), "Terminei" com take pendente, sair da tela desliga a câmera.
- **Staging:** no navegador embutido a câmera é bloqueada, então só o caminho sem câmera e a navegação (com câmera falsa nos testes). A bateria no iPhone, no fim, é o teste real, com a Vanessa.

## 7. Fica com quem constrói

- Taxa exata por resolução e o recuo se o aparelho recusar.
- Velocidade inicial do teleprompter.
- Desenho do bloco e da folha, seguindo o artifact.
- Ícones.
- Como o processamento lê `meta.take`, que é do plano 08.
- Qual grupo do plano é "corpo" e qual é "final" (segue `RoteiroGravacao`: `g` gancho, `m` módulo/corpo, `c` final).
- Limite de tentativas por take.
