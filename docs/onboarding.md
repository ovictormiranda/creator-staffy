# Onboarding (Mac)

1. Instale o Node 22 e o uv (`brew install node@22 uv`) e o ffmpeg (`brew install ffmpeg`).
2. `cd app && npm ci` e `cd ../worker && uv sync`.
3. Crie `_secrets/credentials.env` com os nomes de `app/.env.example` e `worker/.env.example`. Para rodar o app no Mac, copie as variáveis do app para `app/.env.local`. Os dois ficam fora do git.
4. Rode `make check` na raiz: tudo deve ficar verde, mesmo sem nenhuma credencial.
5. `cd app && npm run dev` e abra http://localhost:3000.

## Worker de edição no Mac (plano 08a)

O worker pega os pedidos de "Mandar para edição", edita sozinho e publica os vídeos na revisão. Ele roda pelo launchd, volta se cair e mantém o Mac acordado só enquanto edita um pedido (`caffeinate`). Com o Mac desligado, o pedido espera na fila e a sessão mostra "o computador do Victor está desligado".

1. `brew install ffmpeg uv` (o ffmpeg precisa ter `libx265`: `ffmpeg -encoders | grep x265`).
2. No `_secrets/credentials.env`, acrescente as variáveis de `worker/.env.example`:
   - `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (uma secret key `sb_secret_…` criada só para o worker, em Project Settings → API Keys) do projeto (**staging** primeiro; prod só com aprovação);
   - `R2_*` do bucket do mesmo ambiente;
   - `ANTHROPIC_API_KEY_WORKER_MAC` (ou `ANTHROPIC_API_KEY`): chave da Anthropic só do worker;
   - `WHISPER_LARGE_DIR` e `WHISPER_SMALL_DIR`: as pastas `whisper-large` e `whisper-small` que já estão em `creatoros` (só leitura);
   - `WORK_DIR`: `…/creatorstaffy/dados/worker/trabalho`;
   - opcionais: `WORKER_ID` (padrão: nome do Mac), `PARALELO` (vídeos ao mesmo tempo; padrão metade dos núcleos), `ANTHROPIC_MODEL`, `ANTHROPIC_MODEL_IMAGEM`.
   - opcionais do 08c: `ANTHROPIC_MODEL_REVISOR` e `ANTHROPIC_MODEL_AGENTE` (padrão `claude-sonnet-5-5`), `TETO_PROMAX_USD` (5), `TETO_PROMAX_MIN` (120), `TETO_PROMAX_TURNOS` (400), `LIMITE_IA_MES_USD` (55). No Vercel (app): `LIMITE_IA_MES_USD` para o cartão do Mais.
3. `bash worker/scripts/instalar.sh` — o macOS não deixa um serviço em segundo plano ler Documentos, então o script copia o worker, os modelos do Whisper e uma cópia do `credentials.env` (só o seu usuário lê) para `~/Library/Application Support/CreatorStaffy`, confere tudo (`check-config`, com uma leitura no Supabase e no bucket) e liga. Mudou alguma chave ou o código: rode de novo. Logs: `~/Library/Application Support/CreatorStaffy/logs/worker.log` e `worker.err`.
4. Para desligar: `worker/scripts/instalar.sh --parar`. Para trocar de ambiente: `WORKER_AMBIENTE=prod` (ou `staging`) no `credentials.env` e o `instalar.sh` de novo. Os nomes aceitos por ambiente estão em `worker/.env.example`; o `check-config` mostra qual nome foi usado em cada variável (nunca o valor).
5. Teste de referência (sem banco nem R2, com os brutos reais de `creatoros`): `cd worker && set -a && source ../_secrets/credentials.env && set +a && uv run staffy-worker referencia clea` (também `vestido-estampado`, `morcego`, `vestido-longo`, e as de 03/12: `pijama`, `regata`, `blusa`). `--nivel pro_max` roda o agente (gasta API, até o teto). Retoma se for interrompido; o relatório fica em `WORK_DIR/referencia/<nome>-<nivel>.json` (com custo e tempo de cada etapa).

As contas que faltam (Resend, Modal) entram aqui nos planos 09 e 11.
