# Creator Staffy: design da fase 1 (sair do claude.ai + multiplicação automática)

Data: 29/11/2026 · Autor: Victor (com o Claude, sessão de brainstorming) · Status: aprovado pelo Victor em 29/11/2026

## 1. Intenção e o porquê

A Vanessa (creator de moda no TikTok Shop, primeira usuária) usa hoje o **CreatorOS Estúdio**: um HTML único (`produto/app/index.html` + `app.js`, idêntico a `creatoros/CreatorOS Estúdio.html`) publicado como artifact no claude.ai, aberto com o login do Victor. A edição e a multiplicação dos vídeos são feitas pelo Claude no Mac do Victor, e o bruto chega por AirDrop.

Queremos que ela tenha **autonomia**: login próprio no iPad e no iPhone; enviar o bruto pelo próprio app; pedir a multiplicação e receber os vídeos para revisar, **sem o Victor intervir**; sem perder nenhum dado; sem o limite de 1 GB. É também a base do SaaS (multi-creator, painel da mentora, planos no futuro).

## 2. Objetivos, não-objetivos e anti-objetivos

**Objetivos**
1. Paridade funcional com o protótipo atual (todas as telas e fluxos: Estúdio com agenda, preparação, roteiro editável com versões e ✨ IA, formatos, teleprompter, envio, vídeo avulso, revisão com aprovar/reprovar com motivo, arquivo, placar e cronômetros, histórico com lixeira e teste; abas Produtos, Vídeos, Creators, Insights, Como usar), com a interface reconstruída no design system oficial.
2. Login próprio (Supabase Auth) e dados no Postgres com RLS por creator.
3. Upload do bruto original (1–3 GB) direto do iPhone/iPad para o Cloudflare R2.
4. Multiplicação disparada pelo app, sem operador: worker automático com o Claude (API) nos pontos de decisão que hoje são humanos.
5. Migração completa e conferida dos dados atuais (artifact, curadoria embutida no HTML, SQLite).
6. Site público mínimo (produto, contato, privacidade, termos, callback do TikTok).

**Não-objetivos (fase 1)**
- Curadoria automática de produtos novos (coleta de virais). Continua feita pelo Victor + Claude, em conta separada; o resultado entra no banco e aparece com ★. A Vanessa segue autônoma com o roteiro do app (banco de ganchos do nicho + catálogo + IA + DNA), como já faz hoje.
- Integração com a API do TikTok Shop (revisões pendentes).
- Planos, cobrança, onboarding de outras creators, painel da mentora (só o modelo de dados fica pronto para eles).
- Atualização automática do caderno de aprendizados (DNA). Nesta fase os eventos são registrados e usados nos prompts; o caderno continua sendo atualizado pelo Victor com o Claude, com aprovação dela.
- Vídeos curtos sem fala (fora do escopo por decisão dela, 27/11).
- Modo offline completo e app nativo.

**Anti-objetivos (falhou mesmo que funcione)**
- Um vídeo com áudio fora de sincronia, corte no meio de palavra ou qualidade pior que a do Mac chega à revisão dela.
- Qualquer dado do protótipo se perde ou some (sessões, posts, edições, motivos de reprovação, agenda, amostras, roteiros, histórico, lixeira).
- Um segredo aparece no front, no git ou no chat.
- A Vanessa precisa pedir algo ao Victor para o fluxo do dia a dia andar (exceto "precisa de ajuda" e curadoria profunda).
- O fluxo dela passa a depender de outra ferramenta além do TikTok e do Creator Staffy.

## 3. Restrições

- Orçamento até R$ 500/mês; tempo do Victor 10–20 h/mês (o agente constrói; o Victor aprova e testa).
- Regras invioláveis: segredos só em variáveis de ambiente (Vercel, Modal) ou `_secrets/credentials.env`; nunca usar a conta TikTok da Vanessa; backup completo antes de migrar; o protótipo atual segue no ar até ela validar; não apagar nada da pasta `creatoros`; parar para aprovação ao fim de cada etapa e antes de ação irreversível (deploy, migração, criação de conta, cobrança).
- Vercel Hobby só para uso não comercial (ok enquanto for só a Vanessa; ao cobrar, migrar de plano).
- Método: curso-vibecoding (brainstorming → plano → TDD → 5 revisões → main; guia de design; guia de deploy) + vibe-coding-toolkit prompt 11 (base Next.js, docs).
- Qualidade de corte e áudio do `PROCESSAMENTO.md` (v3) não muda: entra na 1ª sílaba, sai no fim da última palavra, emendas ~0,1 s, zoom alternado, −14 LUFS, `sync.py` = 0.
- Interface em pt-BR seguindo as regras de texto do design system; iPad primeiro, também iPhone e desktop.

## 4. Abordagens consideradas

**Migração e momento da virada**
- *Virada única* (app + nuvem prontos de uma vez): ela espera semanas; risco concentrado. Descartada.
- *Duas etapas* (**escolhida pelo Victor**): etapa 1 = app novo completo + upload pelo iPhone + worker automático rodando no Mac do Victor (sem operador, mas o Mac precisa estar ligado); etapa 2 = o mesmo worker na nuvem, depois de provar qualidade igual à do Mac. Ela sai do claude.ai e do AirDrop mais cedo.

**Como o worker decide o que hoje é humano**
- *A. Pipeline fixo + Claude nos pontos de decisão* (**escolhida**): os scripts rodam sempre na mesma ordem; o Claude é chamado com saída estruturada (JSON validado) onde hoje há julgamento. Previsível, testável, ~US$ 0,10–0,40 por sessão. Caso imprevisto → "precisa de ajuda".
- *B. Agente Claude operando o servidor* (como no Mac hoje): mais flexível, mas lento, ~US$ 2–6 por sessão, resultado variável e difícil de testar. Descartada.
- *Só código, sem Claude*: perde o julgamento que se quer manter. Descartada.

**Acesso ao banco**
- *Drizzle (padrão do prompt 11)*: conecta direto no Postgres e passa por cima do RLS. Descartado nesta base.
- *supabase-js + migrações SQL no git (Supabase CLI) + tipos gerados* (**escolhido**, decisão do Claude aceita pelo Victor): o RLS vale em toda leitura do app. A regra do prompt 11 de "build e check sem conexão com banco" se mantém.

**Onde roda o worker na etapa 2**
- *Modal* (**escolhido**, decisão do Claude): Python puro, sem Docker/IAM para manter, ~US$ 0,15 por sessão, dentro dos US$ 30/mês de crédito grátis.
- *Cloud Run Jobs (GCP)*: ~15 sessões grátis/mês e depois ~US$ 0,30 cada; exige imagem, registry e IAM. Alternativa se o Modal não servir.

## 5. Arquitetura

```
iPhone/iPad (PWA, Safari)
  │  login (Supabase Auth, código por e-mail)
  │  telas (Next.js + design system)
  ├─► Vercel: Next.js App Router
  │     /            site público (produto, contato) · /privacidade · /termos
  │     /auth/tiktok/callback  (porta a página atual, mesmo comportamento)
  │     /app/...     app atrás de login
  │     /api/ia      IA dos botões ✨ e "Gerar com IA" (Anthropic, chave no servidor)
  │     /api/upload/*  URLs assinadas de multipart do R2 (criar, assinar partes, concluir, abortar)
  │     /api/media/*   URLs assinadas de leitura/download dos finais e capas
  │     /api/jobs      cria o pedido de multiplicação (linha em `jobs`)
  ├─► Supabase (região São Paulo): Auth + Postgres + RLS (+ Realtime para status do job)
  └─► Cloudflare R2 (bucket privado): raw/ · final/ · capas/ · backups/

Worker (Python + ffmpeg): etapa 1 no Mac (launchd, consulta a fila) · etapa 2 no Modal
  pega job → baixa o bruto do R2 → Whisper no próprio worker (faster-whisper large, palavras com tempo)
  → seg → tight → plan → clips → sync → build → sync → ver → textos
  → sobe finais + capas no R2 → grava `videos` no Supabase → job pronto (ou precisa de ajuda + e-mail ao Victor)
```

- Repositório oficial: `~/Documents/personal data/personal-projects/creatorstaffy/` (git), separado da pasta `creatoros`, que fica só como referência do histórico (somente leitura: nada é apagado nem alterado lá). Locais fora do git dentro do `creatorstaffy`: `_secrets/credentials.env` (o Victor copia só as chaves necessárias), `dados/` (backups da migração e arquivos de trabalho do worker no Mac). Monorepo simples: `app/` (Next.js), `worker/` (Python, pytest), `supabase/` (migrações e seeds), `docs/`. Remoto: repositório **privado** no GitHub do Victor (criação = aprovação dele), ligado ao projeto Vercel `mirandalabs` (time miranda-labs) com deploy automático no push para `main`. O conteúdo estático atual de `produto/oauth-callback` é substituído pelo Next.js, mantendo a URL `https://mirandalabs.vercel.app/auth/tiktok/callback` funcionando igual.
- Desvio registrado do guia de deploy do curso (padrão DigitalOcean App Platform): usamos o Vercel, que já existe e é o alvo do handoff.
- Ambientes: Supabase tem 2 projetos grátis → `staging` (testes e ensaio da migração) e `prod`. R2: um bucket por ambiente.

## 6. Modelo de dados (Postgres)

Todas as tabelas de dados da creator têm `creator_id`, `created_at`, `updated_at`, `deleted_at` (lixeira) e `is_teste`. Exclusão é sempre lógica, com confirmação na interface.

- **Acesso:** `creators` (id, nome, handle); `membros` (user_id, creator_id, papel: `dona` | `mentora` | `operador`). RLS: o usuário lê/escreve as linhas cujo `creator_id` está nas suas participações (função `is_member(creator_id)`); `mentora` só lê (pronto para o futuro painel). Cadastro aberto desligado; contas criadas por convite.
- **Catálogo e curadoria:** `produtos` (do catálogo + adicionados por ela; nicho, categoria, dados da curadoria, ★ se tem curadoria profunda); `amostras` (status tenho/pedi/quero por produto); tabelas de referência importadas do JSON embutido no HTML (`ref_videos` 1.311, `ref_catalogo` 513, `ref_creators` 13, `insights`, `templates_gancho` 25, `ctas_base`, `modulos_base`, `formatos`, `exemplos`). Referências são globais (leitura para qualquer membro) com coluna `creator_id` nula, ou por creator quando vierem de curadoria dela.
- **Produção:** `agenda` (dia, itens programados × realizados, motivo de repetição); `roteiros` (por produto; ganchos, módulos, CTAs, formatos, contexto; cada item com versões `{hist, i, alts}` como no protótipo, em JSONB); `sessoes` (produto, tipo `normal` | `unico` | `avulso`, cenários, modo, corpo, nvid, gextra, pedido, status, cronômetros, edições do roteiro); `brutos` (sessão, chave no R2, nome, tamanho, duração, status do upload); `jobs` (sessão, status `na_fila` | `processando` | `pronto` | `precisa_ajuda` | `erro`, tentativas, etapa atual, log, custo de IA, início/fim, worker); `videos` (sessão, n, nome, fala, duração, chave do final e da capa no R2, headline/legenda/hashtags em JSONB com versões, status `pendente` | `aprovado` | `reprovado`, motivo, tempo de revisão, arquivado, baixado em).
- **DNA:** `eventos` (só inclusão): tipo (editar_roteiro, editar_texto, aprovar, reprovar, trocar_versao, gerar_ia…), alvo, antes, depois, motivo, quando. `dna_docs` (perfil e caderno de aprendizados, versionados; importados de `perfis/creator-principal/`).
- **Dados de desempenho:** importação do SQLite `dados/creatoros.db` (185 vídeos dela, 415 comentários classificados, GMV por vídeo, respostas usadas) em `desempenho_videos`, `comentarios`, `respostas_usadas`.
- `localStorage` fica só para preferências de tela (tema, tamanho de fonte do teleprompter).

## 7. Fluxos principais

**Login.** Código de 6 dígitos por e-mail (OTP do Supabase), não link mágico: no iPad, o app instalado na tela inicial não recebe o link aberto pelo Mail. Sessão longa. Contas: Vanessa (`dona`) e Victor (`operador`).

**Envio do bruto.** Na sessão, ela escolhe o arquivo pelo app **Arquivos** ("Escolher arquivo"). Upload multipart direto para o R2 (partes de ~64 MB, 3–4 em paralelo, retomável se a conexão cair, barra com `UploadProgress`). Ao concluir, `brutos` registra tamanho e duração e a sessão vai para `gravado`.
Resultado do teste do plano 00 (30/11/2026, bruto de 7:44 gravado pelo app do TikTok): pela **Fototeca**, o iOS entrega ao Safari uma cópia recomprimida (H.264 15 Mbps, 886 MB, data de criação = hora da exportação); pelo **Arquivos**, chega o original byte a byte (HEVC 6,7 Mbps, 386 MB, data da gravação). Não há atributo de HTML que desligue isso. Decisão do Victor: o fluxo oficial é "Fotos → Compartilhar → Salvar em Arquivos (pasta Creator Staffy) → Escolher arquivo", com a tela de envio orientando passo a passo (plano 07c). O worker marca como "possivelmente recomprimido" o bruto em H.264 cuja data de criação cai a poucos minutos do envio e avisa antes de processar (plano 08). O envio multipart de 886 MB pelo iPhone funcionou sem erro. Um Atalho do iOS no menu Compartilhar fica como melhoria depois do MVP.

**Vários arquivos por sessão.** Como no protótipo (seleção múltipla, lista com duração e "Tirar"), uma sessão pode ter vários brutos (ex.: um por cenário ou gravação retomada). A ordem é a da seleção, e ela pode reordenar. A sessão fica `gravado` quando todos terminam de subir. O worker transcreve cada arquivo, junta as palavras numa linha do tempo única (com o arquivo de origem e o deslocamento) e corta cada trecho do arquivo certo. Uma troca de arquivo conta como indício de troca de cenário para o `cenario_img.py`. Os testes de referência incluem um caso com mais de um arquivo.

**Pedir a multiplicação.** Botão "Gerar vídeos" cria a linha em `jobs`. O status aparece em tempo real (Realtime ou consulta a cada 10 s). Ela pode sair do app.

**Worker (abordagem A).** Pega o job (função SQL `claim_job()` com `FOR UPDATE SKIP LOCKED`, chave service role só no worker). Etapas = pipeline v3 do `PROCESSAMENTO.md` empacotado como módulo Python, com as correções já conhecidas (áudio com `aresample=async=1000:first_pts=0` + `apad`, estéreo forçado, `sync.py` antes e depois do build). Transcrição: Whisper rodando dentro do próprio worker (faster-whisper com os modelos large e small de hoje, int8, por CPU, em blocos de ~2 min, como o `tr.py`), igual no Mac e no Modal. É o modelo que já gerou os cortes validados pela Vanessa; não depende de API externa e o áudio dela não sai do sistema. Na nuvem, os pesos do modelo ficam num volume do Modal (baixados uma vez). Conferência da 1ª e última palavra (`ver.py`) com o modelo small, como hoje. Pontos de decisão do Claude, cada um com entrada mínima e JSON validado:
1. Escolher o melhor take quando há repetição sem "ESSA É A BOA" (entrada: transcrição dos takes + regras).
2. Decidir ajustes de borda/tempo de um gancho fora do padrão (entrada: palavras com tempo + energia).
3. Quando há mais de um cenário sem "CENÁRIO N" falado e o `cenario_img.py` fica em dúvida: conferir quadros (imagem) e agrupar.
4. Revisar a folha de contato de cada vídeo final (imagem) procurando quadro preto, mão no celular, corte estranho.
5. Escrever headline, legenda e 5 hashtags (+ alternativas) no tom dela, com o perfil, o caderno e as últimas edições/reprovações (`eventos`) no prompt.

Regra de saída: vídeo que falha em `sync` (> 40 ms de buraco ou > 150 ms áudio × vídeo), em `ver` ou na revisão do Claude **não chega a ela**. Se sobrarem vídeos bons suficientes (≥ 80% do pedido), a sessão fica `pronto` com a contagem real e os reprovados ficam registrados para o Victor ver; se não, `precisa_ajuda` e e-mail ao Victor (Resend, plano grátis) com o log. Render sempre na qualidade alvo (HEVC 5,8 Mbps, AAC 192k, −14 LUFS): o limite de 20 MiB do artifact deixa de existir. O encoder continua sendo o de hoje (libx265 `veryfast` por CPU, mesmos parâmetros do `clips.py`), com a versão do ffmpeg fixada igual no Mac e no Modal. Assim a imagem sai igual nos dois, e a comparação da etapa 2 inclui uma checagem de SSIM contra o final do Mac (≥ 0,98).

**Depois de "precisa de ajuda".** A Vanessa vê na sessão "Precisa de ajuda: o Victor foi avisado" e, quando houver, os vídeos que passaram (entrega parcial pela regra dos 80%). Ela não precisa fazer nada. O Victor (papel `operador`) tem uma tela simples no app com a lista de jobs, a etapa onde parou, o log, os vídeos barrados e o motivo de cada um. Ele resolve pelo Mac, com o Claude, como hoje, usando dois comandos do pacote do worker: reprocessar a partir de uma etapa com ajustes (forçar take, cenário ou borda) e publicar finais feitos à mão ligados à sessão. Cada caso resolvido vira uma regra ou um teste novo no worker.

**Saúde do worker.** O worker grava um sinal de vida a cada minuto. Se o job ficar `na_fila` por mais de 10 minutos sem worker ativo (o Mac desligado na etapa 1), a sessão mostra "Na fila: o processamento começa quando o computador do Victor ligar" e o Victor recebe um e-mail.

**Meta de tempo.** Uma sessão de ~8 min de bruto fica pronta para revisão em **até 1 hora** depois de "Gerar vídeos", e o processamento começa em até 1 minuto (disparo imediato pelo `/api/jobs`; a varredura da fila é só reserva). O worker renderiza os vídeos em paralelo até caber na meta; o tamanho da máquina no Modal é escolhido pelos testes de referência, dentro do crédito grátis.

**Groq (opcional).** Fica como alternativa se a transcrição local ficar lenta demais para a meta; só entra se empatar nos testes de referência.

**Revisão.** `VideoReviewPlayer` com o vídeo do R2 (URL assinada), headline/legenda/hashtags com versões, trocar, editar e "Gerar com IA" (`onGenerate` → `/api/ia`), aprovar, reprovar com motivo obrigatório, salvar no iPad (download do arquivo original; folha de compartilhar quando disponível), copiar legenda + hashtags. Cada ação vira um `evento`.

**Arquivar.** Mantém o comportamento atual (depois de baixado, o card mostra capa, nome e textos). Diferença: o arquivo final só é apagado do R2 30 dias depois de baixado (custo baixo, dá margem para baixar de novo).

**✨ IA nos roteiros.** Mesmas funções do protótipo (`gerarRoteiro`, trocar/editar/IA por item), agora via `/api/ia` com tipos de pedido fixos no servidor (o front não manda prompt livre), autenticação obrigatória e limite de uso por minuto.

## 8. Design system

Fonte: `produto/design-system/` (v3: 43 componentes React 18 em `window.CreatorStaffy`, `tokens.css`, `tokens.json`, fontes Satoshi, README de cada componente, 3 telas de exemplo). Integração pelo guia 4.3 do curso: portar para componentes React/TypeScript em `app/src/design-system/` (React 19, sem global), tokens como CSS variables + tema do Tailwind, Satoshi via `next/font/local`, página `/design-system` com todos os componentes nos dois temas, `DESIGN.md` na raiz como contrato visual. Raiz do app com `cs-frame`; regras de toque (44 px), breakpoints e textos do README valem em todas as telas. Telas de exemplo servem de referência de layout. Falta o logo: usar o nome em Satoshi 700.

## 9. Migração (nada se perde)

1. **Backup** em `creatorstaffy/dados/backup-artifact-AAAAMMDD/` (fora do git): as 8 coleções do banco do artifact (hoje 142 documentos, 0,5 MB; ler com as ferramentas de artifact do claude.ai), o JSON de curadoria embutido no HTML, cópia do `index.html`/`app.js`, o SQLite e um export do `localStorage` do iPad dela. O protótipo não tem botão de exportar; como ele já sobe para a nuvem o que só existe no aparelho, o banco deve estar completo, mas conferimos com uma página simples de exportação aberta no iPad dela (somente leitura, gera um JSON para baixar).
2. **Mídia:** vídeos ainda não arquivados e as capas vêm das cópias no Mac (`videos-edited/`), não do artifact; são enviados ao R2 e ligados aos posts pelo nome do arquivo.
3. **Importação** por script idempotente (rodável várias vezes), primeiro em `staging`, depois em `prod`, com relatório de contagens coleção × tabela e amostragem de campos (edições, motivos, versões, lixeira, teste).
4. **Virada:** combinar um dia; nesse dia, exportação final do artifact, importação do delta, conferência, e a partir daí trabalho novo só no app novo. O artifact fica no ar, sem uso, até ela validar; nunca é apagado.

## 10. Etapas (cada uma termina com parada para aprovação do Victor)

**Etapa 1: a Vanessa troca de app**
1. **Teste de upload do iPhone (descartável):** página mínima que envia um vídeo de 1–2 GB para um bucket R2 de teste e confere codec, bitrate e tamanho contra o original. *Aprovação antes: criar conta/bucket no Cloudflare.*
2. **Base do projeto:** prompt 11 adaptado (Next.js, TS, Tailwind, ESLint, Vitest, Zod, Pino; sem Drizzle, ver seção 4), `worker/` com pytest, os 9 documentos (README, PRODUCT, AGENTS, CLAUDE, docs/ architecture, design, onboarding, quality, setup), git local. *Aprovação antes: criar o repositório privado no GitHub.*
3. **Design system portado** + `/design-system` + `DESIGN.md`.
4. **Supabase:** projetos staging e prod, migrações, RLS com testes (um usuário não lê dados de outra creator; mentora só lê), Auth com OTP, contas por convite. *Aprovação antes: criar as contas.*
5. **Site público + deploy** no Vercel (`/`, `/privacidade`, `/termos`, callback do TikTok). *Aprovação antes: primeiro deploy e troca do conteúdo do projeto `mirandalabs`.*
6. **Backup e ensaio da migração** em staging, com relatório de contagens. *Aprovação antes de importar em prod.*
7. **Telas do app** em ordem de uso: login → Estúdio (agenda, preparação/roteiro, teleprompter, envio, avulso) → revisão/arquivo → placar/histórico/lixeira → abas de referência → ✨ IA.
8. **Upload, player e download** com o R2 de verdade.
9. **Worker v1 no Mac** (launchd, sem operador), com testes de referência (seção 11).
10. **Uso em paralelo e virada** (seção 9), com a validação dela.

**Etapa 2: a nuvem substitui o Mac**
11. **Worker no Modal:** o mesmo pacote, disparado pelo `/api/jobs` (endpoint web do Modal) + varredura periódica da fila; segredos no Modal. Lado a lado com o Mac nos mesmos brutos até empatar nos testes de referência; então o Mac é desligado do fluxo. *Aprovação antes: criar a conta no Modal e desligar o Mac.*

## 11. Qualidade e verificação

- Front: lint, tipos, Vitest (regras de negócio portadas do `app.js`: contagem de ganchos por `nvid`/`corpo`, agenda, versões), build. RLS testado com usuários de teste.
- Worker: pytest por etapa com fixtures pequenas; **testes de referência** com os brutos reais já processados (vestido estampado, Clea, blusa morcego): bordas de corte a ≤ 0,07 s do corte dela, `sync` = 0, 1ª e última palavra corretas, número de vídeos igual ao plano, −14 LUFS ± 1. Esses testes são o critério para empacotar o pipeline no worker (etapa 1) e para trocar o Mac pelo Modal (etapa 2), e medem também a meta de 1 hora.
- Processo do curso em cada entrega: plano → TDD → 5 revisões (correção, arquitetura, segurança/dados, testes, diff final) → push na `main`.

## 12. Custos estimados (mês, uso da Vanessa, ~90 sessões)

Vercel Hobby R$ 0 · Supabase grátis R$ 0 · R2 ~US$ 1–3 (brutos guardados 30 dias, finais 30 dias após baixados) · Anthropic ~US$ 10–35 (conta pessoal do Victor, com limite de gasto configurado no console) · Modal dentro dos US$ 30 de crédito · Resend R$ 0. Total esperado: **R$ 80–250/mês**, abaixo do teto.

Backups: o plano grátis do Supabase não dá backup baixável → export semanal do banco (pg_dump) para `backups/` no R2, feito pelo worker.

## 13. Riscos

1. Safari recomprime o vídeo escolhido pela Fototeca (confirmado no plano 00; mitigação: fluxo pelo app Arquivos com orientação na tela e checagem de recompressão no worker).
2. A transcrição local não caber na meta de 1 hora numa máquina dentro do crédito (mitigação: medir nos testes de referência; paralelizar blocos; Groq como alternativa).
3. Pontos de decisão do Claude erram em silêncio (mitigação: JSON validado, regra de saída, registros por vídeo e amostragem pelo Victor nas primeiras semanas).
4. Dados divergentes durante o uso em paralelo (mitigação: virada num dia combinado, importação do delta, artifact sem uso depois).
5. Supabase grátis pausa após 7 dias sem uso (uso diário evita; o worker faz uma consulta diária).
6. HEVC não toca em alguns navegadores de desktop (o fluxo dela é iPad/iPhone, onde toca; no desktop, aviso).

## 14. Decisões tomadas pelo Victor nesta sessão

- Paridade total com o HTML atual; duas etapas; worker abordagem A; API da Anthropic na conta pessoal dele.
- Curadoria automática fora desta fase; a Vanessa segue autônoma com o roteiro do app.
- Supabase como banco (com a estrutura da seção 6) e a stack da seção 5.
- Whisper rodando dentro do próprio sistema (worker), não numa API externa.
- Envio do bruto pelo app Arquivos (o caminho pela Fototeca recomprime), com orientação na tela.
- Meta: até 1 hora do pedido até a revisão, para ~8 min de bruto.

## 15. Escolhas do Claude (corrigíveis)

Monorepo da seção 5 (a pasta `creatorstaffy` foi escolha do Victor); supabase-js em vez de Drizzle; Modal; Whisper rodando no próprio worker (pedido do Victor), Groq só como alternativa; login por código e não por link; exclusão lógica em tudo; regra dos 80% para entregar a sessão; finais e brutos guardados 30 dias no R2; staging + prod no Supabase; e-mail ao Victor pelo Resend; export semanal do banco; importação do SQLite.

## 16. Deixado para quem constrói

Estrutura interna de pastas e componentes; tamanho das partes do multipart; Realtime ou consulta para o status; formato exato dos prompts e esquemas JSON do Claude; escolha de modelo por ponto de decisão (custo × qualidade); bibliotecas de apoio (S3 SDK); detalhes de PWA (manifest, ícones com o nome, sem service worker de offline).
