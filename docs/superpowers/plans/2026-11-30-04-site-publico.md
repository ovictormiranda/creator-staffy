# Plano 04: site público, callback do TikTok e deploy no Vercel — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publicar o site do Creator Staffy em `https://creatorstaffy.com.br` (página do produto, contato, privacidade e termos), manter funcionando o callback do TikTok em `https://mirandalabs.vercel.app/auth/tiktok/callback` e ligar o deploy automático do Vercel a cada push na `main`.

**Architecture:** As páginas públicas são Server Components estáticos montados com o design system, sem dados do banco. O projeto Vercel `mirandalabs` (time miranda-labs), que hoje serve a pasta estática `creatoros/produto/oauth-callback` enviada pelo CLI, passa a ser ligado ao repositório `ovictormiranda/creator-staffy` com a pasta raiz `app/`. Produção usa o Supabase de prod; os previews usam o de staging. O DNS do domínio fica no Cloudflare, apontando para o Vercel sem proxy.

**Tech Stack:** Next.js 16 (App Router, `cacheComponents`), design system `@/design-system`, Vitest + Testing Library, Vercel (Hobby), Cloudflare DNS e Email Routing.

**Spec:** `docs/superpowers/specs/2026-11-29-creator-staffy-fase1-design.md` (seções 2, 5 e 10, passo 5). Roteiro: `docs/superpowers/plans/2026-11-29-00-roteiro-fase1.md`.

## Global Constraints

- Textos em pt-BR, regras do `DESIGN.md`: "você", frases curtas, caixa de frase, sem emoji, sem exclamação, um único botão `accent` por tela, cor e medida só por token.
- Site público sem login, sem formulários, sem cookies de rastreamento e sem scripts de terceiros.
- O callback do TikTok continua respondendo em `/auth/tiktok/callback` com o mesmo comportamento da página atual: mostra o código, botão "Copiar código", limpa a URL com `history.replaceState`, escapa o texto de erro, `noindex` e `Referrer-Policy: no-referrer`. A URL `https://mirandalabs.vercel.app/auth/tiktok/callback` cadastrada no app "Creator X" não pode quebrar.
- `/app`, `/entrar`, `/design-system` e `/auth/*` ficam fora dos buscadores.
- O Vercel Hobby é para uso não comercial: nada de cobrança, planos ou checkout no site nesta fase.
- Textos de privacidade e termos são rascunhos para o Victor revisar (e, se ele quiser, um advogado). Controladora: Miranda Labs (CNPJ 60.991.097/0001-73). Nenhum dado pessoal da Vanessa, do Victor ou de clientes no site além do e-mail de contato.
- Ações no Vercel, no Cloudflare e no registro.br são do Victor (o agente guia passo a passo); o primeiro deploy de produção e a troca do conteúdo do projeto `mirandalabs` precisam da aprovação dele.

## Review Focus

1. Celular a 390 px: nenhuma rolagem lateral em `/`, `/contato`, `/privacidade`, `/termos`; botões com pelo menos 44 px. Verificação visual na Task 6.
2. Callback do TikTok chamado com `?error=<script>…` ou sem nenhum parâmetro → mostra a mensagem sem executar nada e sem quebrar. Teste na Task 4.
3. Buscadores: `/app`, `/entrar`, `/design-system` e `/auth/*` não podem ser indexados; o sitemap só lista as páginas públicas. Teste na Task 5.
4. Deploy de preview usando o Supabase de produção por engano → não pode acontecer: cada ambiente do Vercel tem as variáveis do seu projeto. Verificação na Task 7.
5. Domínio com e sem `www`, e o antigo `mirandalabs.vercel.app` → todos respondem com HTTPS válido; `www` redireciona para o domínio sem `www`; o callback antigo continua no ar. Verificação na Task 8.

---

### Task 1: Moldura pública e página inicial

**Files:**
- Create: `app/src/app/(publico)/layout.tsx`, `app/src/app/(publico)/_componentes/Cabecalho.tsx`, `app/src/app/(publico)/_componentes/Rodape.tsx`, `app/src/app/(publico)/page.test.tsx`
- Move: `app/src/app/page.tsx` → `app/src/app/(publico)/page.tsx` (reescrita)
- Modify: `app/src/app/layout.tsx` (`metadataBase` a partir de `NEXT_PUBLIC_SITE_URL`, com padrão `https://creatorstaffy.com.br`; título padrão e `template: "%s · Creator Staffy"`)

**Interfaces:**
- Produces: `Cabecalho` (nome "Creator Staffy" em Satoshi 700, link "Contato"), `Rodape` (links "Privacidade", "Termos", "Contato" e "© 2026 Miranda Labs"), usados por todas as páginas públicas.

Conteúdo da página inicial (copy fixa, posicionamento "grave uma vez, poste dezenas"):
- Eyebrow "Para creators de TikTok Shop"; título dividido em peso: **Grave uma vez,** poste dezenas.; subtítulo "O Creator Staffy monta o roteiro com dados, guia sua gravação e transforma um bruto em dezenas de vídeos prontos para revisar."
- Passos com `StepBadge` (acid sobre painel ink, a assinatura do design system): 1 "Roteiro com dados" (ganchos tirados de vídeos que venderam), 2 "Gravação guiada" (teleprompter por cenário, no iPad), 3 "Multiplicação" (um bruto vira de 30 a 60 vídeos), 4 "Revisão e post" (você aprova, ajusta e posta no TikTok).
- Seção de princípios em `Card`s: "Dados, não achismo", "Você tem a palavra final", "Qualidade de imagem e áudio".
- Chamada: "O Creator Staffy está em teste fechado." + `Button variant="accent"` "Fale com a gente" → `/contato`. Nenhum outro `accent` na página.

- [ ] **Step 1: Testes que falham** (`page.test.tsx`): renderiza o `h1` com "Grave uma vez,"; existem exatamente 4 `StepBadge` com rótulos 1–4; há um único elemento `.cs-btn-accent` e ele aponta para `/contato`; o rodapé tem links para `/privacidade`, `/termos` e `/contato`.
- [ ] **Step 2: Rodar** `npm test -- --run "src/app/(publico)"` → FAIL. **Step 3: Implementar** (layout com `cs-frame`, largura máxima de leitura, responsivo de 390 a 1280 px). **Step 4: Rodar** → PASS; `npm run check` e `build` verdes.
- [ ] **Step 5: Commit** (`feat(site): página inicial`).

### Task 2: Privacidade e termos

**Files:**
- Create: `app/src/app/(publico)/privacidade/page.tsx`, `app/src/app/(publico)/termos/page.tsx`, `app/src/app/(publico)/_componentes/TextoLegal.tsx`, `app/src/app/(publico)/legal.test.tsx`

**Interfaces:**
- Produces: `TextoLegal({ titulo, atualizadoEm, children })`: moldura de leitura (h1, data "Atualizado em 30 de novembro de 2026", sumário com âncoras para cada `h2`).

Conteúdo mínimo (LGPD), em linguagem simples:
- **Privacidade:** quem é a controladora (Miranda Labs, CNPJ, e-mail `suporte@creatorstaffy.com.br`); que dados tratamos (e-mail de login; vídeos brutos e finais; roteiros, textos e histórico de edições; métricas e GMV quando a creator conectar a conta TikTok, somente leitura); para quê (prestar o serviço: editar, multiplicar, gerar textos, aprender o estilo da creator); com quem compartilhamos, como operadores (Supabase, Cloudflare, Vercel, Anthropic, Resend; TikTok somente quando a creator autoriza) e a transferência internacional que isso envolve; por quanto tempo (brutos 30 dias, finais 30 dias depois de baixados, conta e textos enquanto a conta existir; exclusão a pedido); segurança (acesso por creator, chaves só no servidor, conexões cifradas); direitos do titular (art. 18 da LGPD: acesso, correção, exclusão, portabilidade, informação sobre compartilhamento, revogação do consentimento) e como exercer (e-mail, resposta em até 15 dias); cookies (só o de sessão do login, sem rastreamento); uso de IA (os textos sugeridos são gerados por IA e sempre editáveis; os dados não são usados para treinar modelos de terceiros, conforme os termos dos fornecedores); menores (o serviço é para maiores de 18 anos).
- **Termos:** o serviço e a fase de teste fechado (por convite, sem cobrança); conta e responsabilidade pelo acesso; conteúdo da creator (é dela; licença limitada para processar e armazenar só para prestar o serviço); uso aceitável (sem conteúdo ilegal, sem usar vídeos de terceiros sem direito); regras do TikTok (a creator segue as políticas do TikTok e do TikTok Shop; o Creator Staffy não posta por ela nesta fase); IA (sugestões, a creator revisa antes de publicar); disponibilidade e limitação de responsabilidade; encerramento e exportação dos dados; alterações dos termos; foro (comarca de Itaguaí, RJ) e lei brasileira.

- [ ] **Step 1: Testes que falham** (`legal.test.tsx`): cada página tem `h1`, a data de atualização e um `h2` para cada seção listada acima (nomes exatos definidos no teste); a privacidade cita "Miranda Labs", o CNPJ e "suporte@creatorstaffy.com.br"; o sumário tem um link por `h2` e cada link aponta para um `id` existente.
- [ ] **Step 2: Rodar** → FAIL. **Step 3: Implementar.** **Step 4: Rodar** → PASS.
- [ ] **Step 5: Commit** (`feat(site): privacidade e termos (rascunho para revisão)`).

### Task 3: Contato

**Files:**
- Create: `app/src/app/(publico)/contato/page.tsx`, `app/src/app/(publico)/contato/page.test.tsx`

Conteúdo: título "Fale com a gente", texto curto ("Dúvidas, suporte ou quer testar o Creator Staffy? Escreva para a gente."), `Button` com `href` `mailto:suporte@creatorstaffy.com.br` e o endereço visível em texto (para copiar), prazo de resposta ("Respondemos em até 2 dias úteis"). Sem formulário.

- [ ] **Step 1: Teste que falha:** link `mailto:suporte@creatorstaffy.com.br` presente e o endereço aparece como texto. **Step 2–4:** RED → implementar → GREEN. **Step 5: Commit** (`feat(site): contato`).

### Task 4: Callback do TikTok

**Files:**
- Create: `app/src/app/auth/tiktok/callback/page.tsx` (Server Component com `metadata` `robots: noindex` e título "Autorização recebida"), `app/src/app/auth/tiktok/callback/CodigoRecebido.tsx` (`"use client"`), `app/src/app/auth/tiktok/callback/CodigoRecebido.test.tsx`

**Interfaces:**
- Produces: `CodigoRecebido()`: lê `code` e `error` de `window.location.search` num efeito; com `code`, mostra "Código de autorização:", o código num bloco de texto e o `Button` "Copiar código" (troca para "Copiado" ao copiar); sem `code`, mostra "Nenhum código recebido." e, se houver, "Erro: <texto>" como texto puro; sempre chama `history.replaceState(null, "", location.pathname)`. Aviso fixo: "Página de desenvolvimento. O código expira em poucos minutos e só funciona junto com a chave secreta do app, que nunca fica neste site."

- [ ] **Step 1: Testes que falham:** com `?code=abc123&state=x` mostra `abc123` e o botão; clicar copia `abc123` (`navigator.clipboard.writeText` simulado) e o rótulo vira "Copiado"; com `?error=<img src=x onerror=alert(1)>` não cria nenhum elemento `img` e mostra o texto; sem parâmetros mostra "Nenhum código recebido."; `history.replaceState` é chamado com o caminho sem a query.
- [ ] **Step 2–4:** RED → implementar com o design system → GREEN.
- [ ] **Step 5: Commit** (`feat(site): callback do TikTok no Next`).

### Task 5: Buscadores e cabeçalhos de segurança

**Files:**
- Create: `app/src/app/robots.ts`, `app/src/app/sitemap.ts`, `app/src/app/seo.test.ts`, `app/src/lib/cabecalhos.ts`, `app/src/lib/cabecalhos.test.ts`
- Modify: `app/next.config.ts` (função `headers()` usando `cabecalhos.ts`)

**Interfaces:**
- Produces:
  - `robots()`: permite `/`, bloqueia `/app`, `/entrar`, `/design-system`, `/auth/`, `/api/`; aponta para o sitemap.
  - `sitemap()`: só `/`, `/contato`, `/privacidade`, `/termos`, com a URL base de `NEXT_PUBLIC_SITE_URL` (padrão `https://creatorstaffy.com.br`).
  - `CABECALHOS` em `cabecalhos.ts`: para todas as rotas, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Strict-Transport-Security: max-age=63072000; includeSubDomains`; para `/auth/:path*`, `Referrer-Policy: no-referrer` e `X-Robots-Tag: noindex`.

- [ ] **Step 1: Testes que falham:** `robots()` bloqueia as 5 rotas; `sitemap()` tem exatamente as 4 URLs públicas; `CABECALHOS` contém as regras acima e a regra de `/auth` vem depois da geral (para prevalecer).
- [ ] **Step 2–4:** RED → implementar → GREEN; `build` verde.
- [ ] **Step 5: Commit** (`feat(site): robots, sitemap e cabeçalhos de segurança`).

### Task 6: Verificação visual

- [ ] **Step 1:** subir o build de uma cópia do app no Chromium da nuvem (como no plano 02) e capturar `/`, `/contato`, `/privacidade`, `/termos` e `/auth/tiktok/callback?code=teste` em 390, 834 e 1280 px, temas claro e escuro.
- [ ] **Step 2:** conferir Review Focus 1 (sem rolagem lateral, alvos de 44 px, um único `accent`) e corrigir o que for de layout; registrar no ledger.
- [ ] **Step 3:** enviar as capturas ao Victor para ele aprovar o visual e os textos (inclusive os rascunhos de privacidade e termos) antes do deploy.

### Task 7: Deploy no Vercel (Victor, com aprovação)

O agente guia, o Victor faz no painel do Vercel:
1. Projeto `mirandalabs` → **Settings → Git → Connect Git Repository** → `ovictormiranda/creator-staffy` (autorizar o app do Vercel no GitHub pessoal, só para esse repositório).
2. **Settings → Build and Deployment:** *Root Directory* `app`, *Framework* Next.js, *Node.js* 22, comandos padrão.
3. **Settings → Environment Variables:**
   - *Production:* `NEXT_PUBLIC_SUPABASE_URL` = `https://muovitbutdkvkzlsuzwn.supabase.co`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = publishable de prod, `NEXT_PUBLIC_SITE_URL` = `https://creatorstaffy.com.br`.
   - *Preview:* as mesmas com os valores de staging (`ecmlotgcfqlusciwbpbz`) e `NEXT_PUBLIC_SITE_URL` vazio (usa o padrão).
   - Nenhuma chave secret nesta etapa (o site não usa).
4. Abrir um deploy de **preview** (branch `site-publico` com push) e conferir com o agente: páginas, callback com `?code=teste`, `/api/health` com a versão do commit, `/app` redirecionando para `/entrar`.
5. **Pedir aprovação** e fazer o merge na `main`: o deploy de produção substitui a página estática atual de `mirandalabs.vercel.app`. Conferir `https://mirandalabs.vercel.app/auth/tiktok/callback?code=teste`.

- [ ] Steps 1–5 concluídos e conferidos (Review Focus 4: o preview mostra a URL de staging no `/api/health`? — acrescentar `ambiente` ao `/api/health`, lido de `VERCEL_ENV`, com teste, antes do passo 4).

### Task 8: Domínio próprio

Depende de o Cloudflare estar *Active* para `creatorstaffy.com.br`.
1. Vercel → projeto → **Settings → Domains → Add**: `creatorstaffy.com.br` e `www.creatorstaffy.com.br` (este redirecionando para o primeiro).
2. Cloudflare → DNS: os registros que o Vercel pedir (tipicamente `A @ 76.76.21.21` e `CNAME www cname.vercel-dns.com`), com a nuvem **cinza** (DNS only), para o Vercel emitir o certificado.
3. Conferir HTTPS nos três endereços e o redirecionamento do `www` (Review Focus 5).
4. Agente: `supabase/config.jsonc` → `site_url = "https://creatorstaffy.com.br"` e `additional_redirect_urls` com `https://mirandalabs.vercel.app`; enviado junto com o `config push` da Task 8 do plano 03.

### Task 9: E-mail de suporte (Cloudflare Email Routing, opcional, com aprovação)

1. Cloudflare → `creatorstaffy.com.br` → **Email → Email Routing → Enable**: o Cloudflare cria os registros MX e SPF da raiz (não conflitam com os do Resend, que ficam em `send.`).
2. Regra: `suporte@creatorstaffy.com.br` → e-mail pessoal do Victor (ele confirma o endereço de destino).
3. Teste: mandar um e-mail para `contato@` e ver que chegou.

### Task 10: Documentação e fechamento

- [ ] Atualizar `docs/setup.md` (Vercel: projeto, pasta raiz, variáveis por ambiente; DNS; e-mail de contato), `docs/architecture.md` (site público e domínio) e o roteiro (plano 04 feito). `make check` verde. Commit.
