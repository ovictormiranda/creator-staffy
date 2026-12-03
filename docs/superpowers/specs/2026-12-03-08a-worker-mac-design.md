# Creator Staffy — plano 08a: worker no Mac (sessão normal) e aviso de vídeos prontos

## Por quê

Objetivo final combinado em 03/12, antes da bateria de testes da Vanessa: ela toca em "Mandar para edição", o Mac edita sozinho em segundo plano, ela recebe "Seus vídeos estão prontos" no iPhone, revisa (07d), salva no iPhone, posta e marca postado. O 07d entregou a revisão; falta a edição automática e o aviso. Hoje a edição é feita à mão pelo Victor com o Claude no Mac (protocolo em `creatoros/produto/app/PROCESSAMENTO.md`), com os scripts de `creatoros/prototype/multiplicacao/`.

O 08 foi dividido (decisão do Victor, 03/12): **08a** = motor do worker + sessão normal nos dois jeitos de gravar + avisos; **08b** = vídeo único, avulso e as ferramentas do Victor para "precisa de ajuda" (reprocessar a partir de uma etapa, publicar à mão). Os dois entram antes da bateria de testes.

## O que é sucesso

- Ela manda uma sessão normal (bruto longo com as palavras faladas **ou** takes gravados pelo app) e, sem ninguém mexer, os vídeos aparecem na revisão do 07d com headline, legenda e hashtags, e chega o push "Seus vídeos estão prontos".
- Nos testes de referência (brutos reais já editados: vestido estampado, Clea, blusa morcego, vestido longo): bordas a ≤ 0,07 s do corte dela, `sync` = 0, 1ª e última palavra conferidas, número de vídeos igual ao plano, −14 LUFS ± 1.
- Meta de tempo (desenho de 29/11): sessão de ~8 min de bruto pronta em até 1 hora; começa em até ~1 minuto se o Mac estiver ligado. É meta medida e relatada nos testes de referência (no MacBook Pro do Victor), não trava a entrega; se passar, o relatório diz onde está o tempo e propõe o ajuste.
- Quando não dá certo, nada errado chega a ela: a sessão fica "precisa de ajuda" e o Victor recebe push.

## Não é objetivo (agora)

- Coerência da história na montagem (registrado como melhoria do worker, exemplos do Victor em 03/12: módulo "Além da fenda…" sem a fenda antes; mostrar as costas logo depois de um gancho que já mostrou as costas). Fica para depois do teste.
- Vídeo único e avulso (08b). Ferramentas do Victor para reprocessar/publicar à mão (08b).
- Curtos sem fala (fora do escopo desde 27/11, decisão da Vanessa).
- Worker na nuvem (Modal, plano 11). E-mail pelo Resend e saúde do worker por e-mail (plano 09).

## Anti-objetivos

- Vídeo com áudio fora de sincronia, palavra cortada, quadro preto ou mão no celular chegar à revisão dela.
- Apagar ou mexer em bruto (regra de 03/12: bruto só sai com a dona).
- Segredo fora de `_secrets/credentials.env` no Mac / variáveis do Vercel.

## Restrições

- Roda no Mac do Victor (macOS, launchd), Python 3.12 com `uv` (pacote `worker/` já existe com `config.py`, `cli.py`, pytest e ruff). ffmpeg com versão fixada. Whisper local: faster-whisper, modelos large e small das pastas `creatoros/whisper-large` e `whisper-small` (copiados ou apontados por `WHISPER_LARGE_DIR`/`WHISPER_SMALL_DIR`), int8, CPU, blocos de ~2 min.
- O áudio dela não sai do sistema (Whisper local). Claude pela API da Anthropic (chave pessoal do Victor), só nos pontos de julgamento, com saída JSON validada.
- Orçamento: até R$ 500/mês no total; Claude ~US$ 0,10–0,40 por sessão. Custo de IA gravado em `jobs.custo_ia_usd`.
- Fonte dos scripts: `creatoros/` é **somente leitura**; o código é copiado/portado para `worker/`.
- Chave service role do Supabase só no Mac (`_secrets/credentials.env`), nunca no app/git.
- O app (Next.js na Vercel) fica atrás do Cloudflare em produção: chamadas do worker ao app precisam passar (testar no staging e, em prod, conferir com o Victor).

## Abordagens consideradas

- **A. Portar os scripts validados como estão, com testes em volta (escolhida pelo Victor, 03/12).** Cada script (tr, seg, tight, plan, clips, sync, build, lagchk, ver, cenario_img, posts) vira uma etapa do pacote com a mesma lógica e números; os testes de referência travam o comportamento; os ajustes que o Victor fazia à mão viram regras, cada uma com o teste do bruto onde apareceu. Rápido e baseado no que ela já validou; herda limitações do protótipo.
- B. Reescrever a montagem guiada pelo roteiro (casar cada trecho com o item do roteiro). Facilitaria a coerência da história, mas perde a referência do que funciona e atrasa o teste. Descartada por agora.

## Como funciona (decidido)

### Fila e ciclo de vida
- "Mandar para edição" já cria `jobs` com `na_fila` (07c1). O worker, rodando pelo launchd (KeepAlive), consulta a fila a cada ~15 s e pega um job com uma função SQL `claim_job(p_worker)` (`FOR UPDATE SKIP LOCKED`; `na_fila` → `processando`, `iniciado_em`, `tentativas + 1`, `worker`). Só service_role chama.
- Cada etapa atualiza `jobs.etapa` e acrescenta uma linha em `jobs.log` (etapa, início, fim, detalhes curtos, sem texto da fala). A pasta de trabalho é `WORK_DIR/<job>`; pode ser retomada (uma etapa que já tem saída válida não roda de novo) se o Mac desligar no meio.
- Fim: `pronto` (≥ 80% dos vídeos pedidos passaram) ou `precisa_ajuda` (menos que isso, ou erro de entrada como bruto ilegível/recomprimido sem saída). Erro inesperado: 3 tentativas com o job voltando para `na_fila`; depois `erro` (tratado como "precisa de ajuda" para avisos e tela).
- **Entrega parcial (desenho de 29/11):** em `precisa_ajuda`, os vídeos que passaram em todas as conferências também são publicados e aparecem na revisão; ela **não** recebe push nesse caso (só o Victor), e a sessão mostra "Precisa de ajuda: o Victor foi avisado". Um ponto de decisão que falha (take ou cenário) barra só os vídeos que dependem daquele item; o resto segue.
- **Mac desligado ou travado no meio (decisão do construtor, registrada):** ao iniciar, o worker retoma o próprio job `processando`. Um job `processando` cujo worker está sem sinal de vida há mais de 15 min volta para `na_fila` **sem** contar tentativa. Só erro de etapa conta tentativa.
- Sinal de vida: o worker grava a cada minuto (`worker_sinal(p_worker)` → linha/coluna com o último sinal) para a tela poder dizer "o computador do Victor está desligado".
- O fluxo manual de hoje (Mais → Brutos para editar → "Marcar como editado") continua existindo para o operador, como plano B.

### Entrada: dois jeitos de gravar uma sessão normal
1. **Jeito de sempre (bruto longo, um ou mais arquivos):** baixa os brutos `enviado` da sessão (fora da lixeira) do R2, extrai áudio com `aresample=async=1000:first_pts=0` (confere duração wav ≈ vídeo), transcreve (tr), achata palavras numa linha do tempo única com arquivo de origem e deslocamento, segmenta por CENÁRIO/GANCHO/MÓDULO/FINAL/DE NOVO/ESSA É A BOA (seg), separa cenários (falado; senão `cenario_img` por cor do fundo; troca de arquivo conta como indício), aperta as bordas (tight: entra 0,02 s antes do início da voz, sai 0,02 s antes do fim da última palavra, corte ≤ 0,07 s do dela).
   - Regras novas vindas dos ajustes manuais (cada uma com teste no bruto de origem): módulo colado no gancho é separado; palavra-chave ouvida errada ("Ódulo", variantes) é aceita por um dicionário de variantes; gancho depois de pausa > 2,5 s não é descartado; cenários sem marcação nem cor distinta → ponto de decisão do Claude.
2. **Gravado pelo app (07c2):** cada bruto tem `meta.take` (`cenario`, `parte` gancho|corpo|final, `k` = item do roteiro, `tentativa`, `boa`). O tipo do item vem do roteiro da sessão pelo `k` (gancho → G, corpo → M, final → CTA/F); o módulo de tamanhos é reconhecido pelo texto, como no `plan` de hoje. Numa sessão mista, o mesmo `k` do roteiro é o mesmo item (fica a melhor tentativa entre as fontes). Usa a tentativa `boa` de cada take (se nenhuma, a última completa; empate → ponto de decisão 1). Transcreve cada take (para bordas, conferência e textos), aperta as bordas (tight) e monta os itens a partir das etiquetas, sem depender das palavras faladas. Uma sessão pode misturar takes do app e arquivos longos: cada bruto segue o seu caminho e os itens se juntam.
- Bruto em H.264 com data de criação a poucos minutos do envio = "possivelmente recomprimido pela Fototeca": segue, mas registra no log e o Victor é avisado junto com o pronto.

### Montagem e render
- `plan` (v3): o app já ajusta o número de ganchos para `nvid`/2, então `nvid` e "2 vídeos por gancho" coincidem; se faltarem ganchos gravados, sai menos vídeo e conta na regra dos 80%. `corpo` '12' | '23' | '34' = mínimo e máximo de módulos no corpo (o 1º vídeo do gancho com o mínimo, o 2º com o máximo). Escolhas aleatórias do modo `aleatorio`/`misturar` usam semente fixa por sessão (mesmo resultado ao reprocessar). Plano: 2 vídeos por gancho (MIN e MAX módulos do `corpo` da sessão: 12, 23, 34) + tamanhos + CTA; modo de cenário da sessão (aleatorio, troca, mesmo, misturar); gancho que já fala de tamanho não repete o módulo de tamanho; evita módulo com palavra-chave do gancho; prefere módulos mais curtos quando o corpo é 3–4; cortes seguidos no mesmo cenário alternam zoom 1,00/1,12. Número de vídeos = `nvid` da sessão.
- `clips`: cada trecho encodado uma vez (1080x1920, 30 fps), áudio com `aresample` + `apad` + duração exata.
- `build` v4: vídeo pelo concat de cópias só-vídeo; áudio cortado/preenchido na duração exata de cada trecho e juntado pelo filtro concat; loudnorm 2 passos −14 LUFS; estéreo forçado; HEVC libx265 veryfast 5,8 Mbps, tag hvc1, AAC 192k (sem o limite de 20 MiB do artifact antigo).
- Paralelo: transcrição em blocos e render de vídeos em paralelo até o número de núcleos, para caber na meta de 1 hora.

### Conferências (regra de saída)
- `sync` em cada trecho e em cada final: buraco de áudio > 40 ms ou áudio × vídeo > 150 ms → barra o vídeo.
- `lagchk`: desvio de cada trecho contra o bruto ≤ ~15 ms (medido por correlação).
- `ver`: whisper-small confere a 1ª e a última palavra de cada trecho.
- Folha de contato (2 quadros/s) de cada final → ponto de decisão 4 (Claude olha: quadro preto, mão no celular, corte estranho).
- Vídeo barrado **não** sobe. Registro por vídeo (motivo) no `jobs.log`. ≥ 80% do pedido → `pronto` com a contagem real.

### Pontos de decisão do Claude (JSON validado, entrada mínima)
1. Escolher o take quando há repetição sem "ESSA É A BOA" (ou takes do app sem `boa`).
2. Borda/tempo de um gancho fora do padrão (palavras com tempo + energia).
3. Cenário em dúvida (quadros como imagem → agrupar).
4. Folha de contato de cada final.
5. Headline, legenda, 5 hashtags + alternativas no tom dela, com o perfil/caderno, as edições e reprovações recentes (`eventos` de vídeo do 07d) e a regra do protótipo (headline até 8 palavras com 1 emoji opcional; legenda 1–2 frases, tom de amiga, termina no carrinho laranja, sem hashtags; exatamente 5 hashtags específicas, nada de #fyp/#modafeminina).
- Resposta fora do esquema → 1 nova tentativa; persistindo, o vídeo/etapa vai para "precisa de ajuda" (nunca inventa).

### Saída no banco e no R2
- Para cada vídeo aprovado nas conferências: sobe final (`c/<creator>/final/<sessao>/<video>.mp4`) e capa (1º quadro aos 0,3 s, 540 px, `c/<creator>/capas/...jpg`) e insere `videos` (sessão, n, nome "G3 · M1 M2 Tam · CTA2", fala, duração, `r2_key`, `capa_r2_key`, `textos` {headline/legenda/hashtags com `hist`, `i`, `alts`}, status `pendente`).
- A sessão continua `gravado` (o 07d mostra "N vídeos prontos · Iniciar revisão").
- Tudo numa função SQL de publicação (`publicar_videos(p_job, p_videos jsonb)`, service_role) que insere os vídeos e fecha o job de uma vez, para a revisão nunca ver metade.

### Avisos no iPhone
- O Mac **não** chama o app (evita o Cloudflare na frente da produção). Ao fechar o job, `publicar_videos` registra um aviso pendente no banco; a rotina de avisos que já roda a cada minuto pelo pg_cron (`/api/avisos/disparar`, 07b1, já funcionando em prod) passa a enviar também esses avisos (reusa `pushReal`): `pronto` → a **dona** recebe "Seus vídeos estão prontos" / "N vídeos de <produto> esperando a sua revisão", url `/app/sessao/<id>`; `precisa_ajuda`/`erro` → o **operador** (Victor) recebe "Sessão precisa de ajuda" com o produto, url da tela de jobs. Avisos registrados para não repetir.
- As chaves de push continuam só no Vercel; o Mac não precisa de segredo do app.

### Telas
- Sessão `gravado` sem vídeos (o `Mandado` do 07c1) mostra o estado do job: "Na fila" (com "o computador do Victor está desligado" se o sinal de vida tiver mais de 10 min), "Editando: <etapa legível>", "Precisa de ajuda: o Victor foi avisado" (e, se houver, os vídeos que passaram já aparecem na revisão).
- Mais → Brutos para editar (operador) passa a mostrar o estado do job, a etapa, o log resumido e os vídeos barrados com o motivo. Reprocessar/publicar à mão ficam para o 08b.

### Testes
- pytest por etapa com fixtures pequenas (áudio/vídeo sintético gerado pelo ffmpeg nos testes).
- **Testes de referência** — comparam **por trecho** (cada gancho/módulo/CTA contra o mesmo trecho no corte dela, casado pelo texto), não vídeo a vídeo; o número de vídeos é comparado com o plano da sessão (marcados, rodam no Mac com os brutos reais de `creatoros/videos-raw` e os cortes dela/aprovados em `creatoros/videos-edited`, lidos sem alterar): vestido estampado, Clea, blusa morcego (inclui os vídeos 23/24 que deram dessincronia), vestido longo (2 cenários sem "CENÁRIO" falado; módulo colado; "Ódulo"; gancho após pausa). Medem bordas, sync, lagchk, ver, número de vídeos, LUFS e o tempo total.
- Caso sintético de takes do app (curto, gravado/gerado para o teste) e um caso misto.
- SQL: `claim_job` (concorrência, só service_role), `publicar_videos` (atomicidade, papéis), sinal de vida.
- App: disparo dos avisos de job (dona × operador, não repete, entrega parcial sem push para ela), estados do `Mandado`.

### Instalação no Mac (Victor, guiado em `docs/onboarding.md`)
- `brew install ffmpeg` (versão fixada), `uv sync` no `worker/`, variáveis em `_secrets/credentials.env` (Supabase prod/staging, R2, Anthropic, Whisper, WORK_DIR, ), `staffy-worker check-config`, plist do launchd (`~/Library/LaunchAgents/com.creatorstaffy.worker.plist`, KeepAlive, logs em `dados/worker/`). Mac sem dormir enquanto há job (`caffeinate` durante o processamento).
- Staging primeiro (um worker apontado para o staging), depois prod com aprovação.

## O que fica para quem constrói
- Estrutura interna do pacote, nomes de módulos, formato do log, quantos processos em paralelo.
- Prompts exatos e esquemas JSON de cada ponto de decisão; modelo por ponto (Haiku para textos/escolhas simples, Sonnet para imagem/folha de contato), dentro do custo.
- Como gerar o caso sintético de takes do app.
- Rótulos legíveis das etapas na tela.
