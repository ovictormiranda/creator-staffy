# Onboarding (Mac)

1. Instale o Node 22 e o uv (`brew install node@22 uv`) e o ffmpeg (`brew install ffmpeg`).
2. `cd app && npm ci` e `cd ../worker && uv sync`.
3. Crie `_secrets/credentials.env` com os nomes de `app/.env.example` e `worker/.env.example`. Para rodar o app no Mac, copie as variáveis do app para `app/.env.local`. Os dois ficam fora do git.
4. Rode `make check` na raiz: tudo deve ficar verde, mesmo sem nenhuma credencial.
5. `cd app && npm run dev` e abra http://localhost:3000.

O worker no Mac (launchd) e as contas (Supabase, Cloudflare, Resend, Modal) entram aqui nos planos 03, 06, 08, 09 e 11.
