# Arquitetura

Detalhes e motivos: spec `superpowers/specs/2026-11-29-creator-staffy-fase1-design.md` (seções 5–7).

```
iPhone/iPad (PWA)
  ├─► Vercel: Next.js (site público, /app, /api/ia, /api/upload/*, /api/media/*, /api/jobs, /api/health)
  ├─► Supabase (São Paulo): Auth por código + Postgres com RLS por creator (+ Realtime)
  └─► Cloudflare R2 (privado): raw/ · final/ · capas/ · backups/

Worker (Python + ffmpeg): etapa 1 no Mac (launchd) · etapa 2 no Modal
  job da fila → baixa bruto → Whisper local → seg/tight/plan/clips/sync/build/ver
  → Claude nos pontos de decisão → finais e capas no R2 → vídeos no Supabase
```

## Login
`/entrar`: e-mail + Turnstile → `signInWithOtp` (navegador) → código de 8 dígitos → `POST /entrar/verificar` (servidor: origem, JSON, Zod, Turnstile, limites no Postgres, `verifyOtp`, cookies `Secure`/`SameSite=Lax`). O proxy renova a sessão e manda quem já está logado direto para `/app`; o layout de `/app` confere o usuário no servidor. Detalhes: `superpowers/specs/2026-11-30-07a-login-design.md`.

## Migração
`migracao/`: backup (cópia + manifesto) → fontes (lê a cópia) → transformar (linhas por tabela, para em caso de dúvida) → sql (um arquivo, transação única, `ON CONFLICT (creator_id, legado_id)`, atualiza só o que mudou, exclusão lógica do que sumiu) → aplicar + relatório. Detalhes: `superpowers/specs/2026-11-30-05-migracao-design.md`.

## Decisões
- Monorepo simples: `app/` (npm), `worker/` (uv), `supabase/`, `docs/`.
- Banco acessado por **supabase-js + migrações SQL (Supabase CLI) + tipos gerados**, sem ORM, para o RLS valer em toda leitura. *Desvio do prompt 11 do vibe-coding-toolkit, que sugere Drizzle.*
- Hospedagem no **Vercel** (projeto `mirandalabs`, time miranda-labs), no domínio `creatorstaffy.com.br` (DNS no Cloudflare). Site público (`/`, `/contato`, `/privacidade`, `/termos`) estático; `/auth/tiktok/callback` mostra o código do TikTok para o desenvolvimento. *Desvio do guia de deploy do curso, que sugere DigitalOcean App Platform.*
- Fila de processamento = tabela `jobs` no Postgres (`claim_job()` com `FOR UPDATE SKIP LOCKED`).
- Worker com pipeline fixo e o Claude (API) só nos pontos de decisão, com JSON validado.
- Transcrição pelo Whisper dentro do worker (faster-whisper large/small), igual no Mac e na nuvem.
- Ambientes: Supabase staging + prod; um bucket R2 por ambiente.
- Variáveis validadas com Zod em tempo de requisição; build sem credenciais; `check:bundle` garante que nenhum segredo vai para o navegador.
