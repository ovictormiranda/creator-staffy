# Setup

## Versões (29/11/2026)
- Node 22.23.5, npm 10.9.9 · Next.js 16.4.6, React 19.3.0, Tailwind 4.3.3, Vitest 5.1.2, Zod 4.6.7, Pino 10.4.0
- Python 3.12.16 (uv 0.13.8), pytest, ruff 0.17.6
- Base gerada com `create-next-app@16.4.6` (`--ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm`).

## Fontes consultadas
- curso-vibecoding (github.com/soumatheusgomes/curso-vibecoding): prompt principal de desenvolvimento, guia de design 4.3, guia de deploy.
- vibe-coding-toolkit (github.com/soumatheusgomes/vibe-coding-toolkit): prompt 11 (base Next.js).
- Documentação do Next.js 16 instalada em `app/node_modules/next/dist/docs/`.

## Ajustes em relação ao template e ao prompt 11
- Fontes Geist do Google removidas (o build baixava da rede); a Satoshi local entra no plano 02.
- `@types/node` 22 (o Vitest 5 exige).
- Sem `export const dynamic` em rotas: incompatível com `cacheComponents`, ligado por padrão.
- Sem Drizzle (ver `architecture.md`). Sem Graphify e sem as skills locais do toolkit nesta etapa (o acesso ao repositório do toolkit pela linha de comando não estava liberado; reavaliar no plano 02).

## Design system (plano 02)
- Portado de `../creatoros/produto/design-system/` (v3) para `app/src/design-system/`: CSS e tokens copiados (sem o `@import` do Google Fonts), 45 componentes reescritos em TSX.
- Testes de paridade: o `bundle.js` original roda nos testes como gabarito (`app/test/ds-oracle.ts`), e as props de todos os `preview.html` originais viram casos de teste (`app/test/ds-previews.ts`).
- ids gerados com `useId` do React (o contador global do original quebraria a hidratação).
- Diferenças mantidas de propósito: ver o fim do `DESIGN.md`.

## Supabase (plano 03)
- Projetos (São Paulo, plano Free): staging `ecmlotgcfqlusciwbpbz`, prod `muovitbutdkvkzlsuzwn`. Chaves publishable/secret no `_secrets/credentials.env` (nunca as legadas anon/service_role).
- Schema e regras de acesso: `supabase/migrations/`. Configuração do login: `supabase/config.jsonc` (CLI 3.4 usa JSONC) e `supabase/templates/codigo.html`.
- Testes do banco: `make db-test` (Postgres 17 embutido via npm, com o calço `supabase/tests/shim.sql`, que imita o Supabase de 2026: nenhum privilégio padrão nas tabelas novas).
- Contas: criadas no painel com "Create new user" + "Auto confirm" (o convite por e-mail mandaria link, não código).
- Estado em 30/11: staging e prod com as duas migrações e a mesma configuração (`config push`). Prod tem a creator Vanessa (`vanessalopess009`) com a Vanessa como `dona` e o Victor como `operador`.
- Para aplicar em prod: `npx supabase link --project-ref muovitbutdkvkzlsuzwn`, `npx supabase db push --remote`, `npx supabase config push --remote=muovitbutdkvkzlsuzwn` (com o `credentials.env` carregado), e depois voltar o link para o staging (`npx supabase link --project-ref ecmlotgcfqlusciwbpbz`) para nenhum comando cair em prod por engano.
- Aplicação: o Victor roda o CLI no Mac (o ambiente do agente não alcança o Supabase): `supabase link`, `db push`, `config push`, `gen types`.

## Site e domínio (plano 04)
- Vercel: projeto `mirandalabs` (time miranda-labs), ligado ao GitHub `ovictormiranda/creator-staffy`. *Root Directory* `app`, Node 22, comandos padrão. A `main` vai para produção; as outras branches viram preview (protegido por login do Vercel).
- Variáveis no Vercel: *Production* com o Supabase de prod e `NEXT_PUBLIC_SITE_URL=https://creatorstaffy.com.br`; *Preview* com o Supabase de staging e sem `NEXT_PUBLIC_SITE_URL`. Nenhuma chave secreta por enquanto.
- `/api/health` mostra o commit (`versao`) e o ambiente (`ambiente`: production, preview ou local).
- Domínio `creatorstaffy.com.br` no registro.br, com DNS no Cloudflare (`april` e `seamus.ns.cloudflare.com`). Registros: `@` e `www` em CNAME para o Vercel, nuvem cinza (DNS only); `www` redireciona 308 para a raiz no Vercel. Resend: `resend._domainkey`, `send` e `rsend`, também DNS only; DMARC `p=none`.
- E-mail de suporte: `suporte@creatorstaffy.com.br` pelo Cloudflare Email Routing (MX `route1-3.mx.cloudflare.net`, SPF da raiz e DKIM `cf2024-1` gerenciados pelo Cloudflare), encaminhado para `byvictormiranda@gmail.com`. Os demais endereços são descartados (catch-all *Drop*).
- E-mail do login: SMTP do Resend (`acesso@creatorstaffy.com.br`), chave `RESEND_API_KEY` só no `credentials.env`, aplicada com `set -a && source _secrets/credentials.env && set +a && npx supabase config push --remote=<ref>`.

## Login (plano 07a)
- Código de 8 dígitos por e-mail (Supabase OTP, `shouldCreateUser: false`). Pedido do código sai do aparelho com o captcha; a conferência roda em `POST /entrar/verificar` (servidor), que grava a sessão por `Set-Cookie`.
- Turnstile (Cloudflare): widget `creator-staffy-prod` (modo gerenciado, hostnames `creatorstaffy.com.br` e `mirandalabs.vercel.app`). Chaves de teste do Cloudflare em local, preview e staging (site `1x00000000000000000000AA`, secreta `1x0000000000000000000000000000000AA`). A secreta de prod fica em `_secrets/credentials.env` como `TURNSTILE_SECRET_KEY_PROD`.
- Variáveis no Vercel (Production / Preview): `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (Config), `TURNSTILE_SECRET_KEY` e `SUPABASE_SECRET_KEY` (Secret).
- Supabase: `auth.captcha` com `secret = env(TURNSTILE_SECRET_KEY)`. Aplicar: staging com `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA npx supabase config push --remote=ecmlotgcfqlusciwbpbz`; prod com `TURNSTILE_SECRET_KEY="$TURNSTILE_SECRET_KEY_PROD" npx supabase config push --remote=muovitbutdkvkzlsuzwn` (com o `credentials.env` carregado).
- Limites da conferência (tabela `privado.tentativas_login`, função `registrar_tentativa_login`): 20 por IP, 5 por e-mail + IP, 30 por e-mail, a cada 10 minutos; e-mail guardado só em hash.
- Funções do Vercel em `gru1` (São Paulo), ao lado do Supabase (`app/vercel.json`).

## Migração do protótipo (plano 05)
- Pacote `migracao/` (TypeScript, Node 22). Nada de dado real no git: tudo fica em `dados/` (ignorado).
- Passos (no Mac, dentro de `migracao/`, depois de `npm ci`):
  1. `npm run backup -- --creatoros "<pasta creatoros>" --nuvem "<backup da nuvem .json>"` → `dados/backup-<data>/` com `manifesto.json` (sha256 de cada arquivo). Nunca sobrescreve.
  2. `npm run gerar -- --backup ../dados/backup-<data>` → `dados/migracao/importacao-<rodada>.sql` e `esperado-<rodada>.json`. Para com a lista de problemas se algo não encaixar.
  3. `npm run ensaio -- --sql … --esperado …` → aplica duas vezes num Postgres local e compara.
  4. `read -s "MIGRACAO_DB_URL?URL: " && export MIGRACAO_DB_URL && npm run aplicar -- --sql … --esperado …` (URL do *Session pooler* do painel, com a senha; nunca no chat nem em arquivo). Transação única: entra tudo ou nada.
- A creator precisa existir no ambiente com o handle `vanessalopess009` (no staging foi criada com o Victor como `operador`).
- **Até a virada, ninguém mexe nos dados dela no app novo.** Na virada: backup novo da nuvem, mesmo fluxo; o que sumiu do protótipo fica com `deleted_at`.

## Arquivos no R2 (plano 06)
- Buckets privados, sem domínio público: `creatorstaffy-staging` (previews) e `creatorstaffy-prod` (produção). Chaves sempre `c/<creator>/raw|final|capas/<sessão>/<id>.<ext>`, geradas no servidor.
- CORS de cada bucket (Cloudflare → R2 → bucket → Settings → CORS policy). Prod:
  ```json
  [{ "AllowedOrigins": ["https://creatorstaffy.com.br", "https://mirandalabs.vercel.app"], "AllowedMethods": ["PUT", "GET", "HEAD"], "AllowedHeaders": ["*"], "ExposeHeaders": ["ETag"], "MaxAgeSeconds": 3600 }]
  ```
  Staging: igual, com `"AllowedOrigins": ["*"]` (os previews mudam de endereço; o acesso continua exigindo link assinado).
- Ciclo de vida (Settings → Object lifecycle rules): só "Abort incomplete multipart uploads after 7 days". Nenhuma regra apaga objetos: quem apaga é a rotina da lixeira.
- Tokens (R2 → Manage API tokens): um por bucket, "Object Read & Write", restrito àquele bucket. Guardar em `_secrets/credentials.env`.
- Variáveis no Vercel (Production → prod; Preview → staging): `R2_ACCOUNT_ID`, `R2_BUCKET` (Config); `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `CRON_SECRET` (Secret; `openssl rand -hex 32`, um por ambiente). Cadastrar antes do deploy que traz o plano 06.
- Envio: `POST /api/upload/{iniciar,assinar,estado,concluir,cancelar}` (partes de 64 MiB, até 5 GB, `.mov`/`.mp4`, links de 15 min); o aparelho manda as partes direto ao R2 e retoma de onde parou (`app/src/lib/upload/enviador.ts`).
- Assistir e baixar: `GET /api/media/{video,capa,bruto}/<id>[?baixar=1]` → 302 para link de 1 hora. "Baixado" só quando a dona baixa o vídeo final.
- Espaço (07d): opcional `LIMITE_ESPACO_GB` (Config, padrão 10 = o grátis do R2). A rotina diária mede o bucket e avisa a dona acima de 80%.
- Lixeira: nada some sozinho. `GET /api/cron/limpeza` (Vercel Cron, todo dia 13:17 UTC, 10:17 em Brasília, para o aviso de espaço não chegar de madrugada, `Bearer CRON_SECRET`) apaga do R2 só os arquivos de itens (ou sessões) na lixeira há mais de 30 dias e marca `arquivo_apagado_em`. A data de entrada na lixeira é sempre a do servidor (gatilho `data_da_lixeira`). Envio que sumiu do R2 (cancelado após 7 dias, ou concluído sem a resposta chegar) é resolvido pelo tamanho do objeto: certo = enviado; senão = falhou e o aparelho recomeça.
- Cópia dos vídeos do protótipo (no Mac, em `migracao/`): carregar as `R2_*` do ambiente e `MIGRACAO_DB_URL` só no terminal (`read -s "VAR?…: " && export VAR`), depois `npm run midia -- --editados "<creatoros>/videos-edited"` (opcional `--mapa mapa.json`, sessão do protótipo → pasta, para casos ambíguos). Usa a versão cheia de cada vídeo (a da pasta `app/` só se faltar a cheia), envia só o que falta e grava as chaves numa transação. Pode rodar de novo sem duplicar.
- Tipos do banco: `app/src/lib/supabase/database.types.ts` recebeu à mão as colunas do plano 06; regerar com `npx supabase gen types typescript --project-id ecmlotgcfqlusciwbpbz > app/src/lib/supabase/database.types.ts` quando der.

## Estúdio e agenda (plano 07b1)
- Telas: `/app` (Hoje: frase do dia, seu dia, semana, para revisar, Meus produtos, histórico), `/app/agenda` (dia, semana, mês), `/app/mais` (avisos, link .ics, conta, trocar creator), `/app/videos` (em breve).
- Banco: `compromissos` (com RRULE), `compromisso_ocorrencias` (status e mudanças por ocorrência), `avisos_push`, `frases_do_dia`; `privado.avisos_enviados` e `privado.agenda_feed` só pelo servidor (`trocar_token_feed`, `token_feed`, `dono_do_feed`, `registrar_aviso`). Treino, estudo, trabalho, casa e outro nascem visíveis só para quem criou.
- Variáveis no Vercel (Preview → staging, Production → prod): `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (Config), `VAPID_PRIVATE_KEY` e `AVISOS_SECRET` (Secret). Gerar: `npx web-push generate-vapid-keys` (um par por ambiente) e `openssl rand -hex 32 | pbcopy`. Opcional: `ANTHROPIC_MODEL` (padrão `claude-haiku-5-5`); a frase do dia usa a `ANTHROPIC_API_KEY` existente.
- Disparo dos avisos: no Supabase de cada ambiente, Database → Extensions → habilitar `pg_cron` e `pg_net`; depois rodar `supabase/manual/avisos-cron.sql` no SQL Editor com o `AVISOS_SECRET` e a URL do ambiente (`https://creatorstaffy.com.br/api/avisos/disparar` em prod; no staging, o endereço fixo da branch no Vercel). Conferir em `cron.job_run_details`.
- iPhone: os avisos só chegam com o app adicionado à tela de início (Safari → Compartilhar → Adicionar à Tela de Início, iOS 16.4+) e depois "Ligar avisos neste aparelho" em Mais.
- Link .ics: Mais → "Criar link"; assinar no iPhone (Ajustes → Calendário → Contas → Adicionar Conta → Outra → Calendário Assinado) ou no Google Agenda (Outras agendas → Do URL). "Trocar link" invalida o anterior.
- Versículos da frase do dia: Bíblia Portuguesa Mundial (domínio público), lista fixa em `app/src/lib/frase/lista-versiculos.json`.

## Preparação, roteiro e ✨ IA (plano 07b2)
- Telas: `/app/sessao/<id>` (preparação) e `/app/sessao/nova?compromisso=&inicio=&produto=` (abre ou cria a sessão da gravação; monta o roteiro se o produto não tiver). Entradas: "Preparar"/"Continuar" na ficha da gravação, no "Seu dia" e no card do produto.
- Banco: `preparar_sessao`, `salvar_sessao` (conferência de versão + eventos), `registrar_pedido_ia` (limite de 30 por hora por pessoa, em `privado.ia_pedidos`); `compromisso_ocorrencias.sessao_id`.
- IA: usa a `ANTHROPIC_API_KEY` (chave do Console da Anthropic, não a assinatura do Claude.ai). Opcionais no Vercel: `ANTHROPIC_MODEL` (itens e frase, padrão `claude-haiku-5-5`) e `ANTHROPIC_MODEL_ROTEIRO` (roteiro inteiro, padrão `claude-sonnet-5-5`). Defina um limite de gasto mensal no Console (Settings → Limits).

## Gravação, envio e avulso (plano 07c1)
- Ela grava com o roteiro no iPad ou no computador e sobe o bruto pelo iPhone, escolhendo o arquivo pelo app Arquivos (a Fototeca entrega uma cópia recomprimida). O envio retoma escolhendo o mesmo arquivo de novo; deixe o app aberto até terminar.
- Até o plano 08: em Mais → Brutos para editar (só operador), baixe o bruto, edite no Mac como antes e toque em "Marcar como editado".
- Banco: `mandar_para_edicao`, `marcar_editado`; `salvar_sessao` aceita as etapas até `bruto`.

## Pendências
- Repositório remoto: github.com/ovictormiranda/creator-staffy (privado), ligado no fim do plano 01.
- E-mail do autor nos commits: `ovictormiranda@users.noreply.github.com` (confirmar).
