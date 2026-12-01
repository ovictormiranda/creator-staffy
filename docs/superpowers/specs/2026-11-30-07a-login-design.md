# Creator Staffy — plano 07a: login e área mínima depois do login

Data: 30/11/2026 · Autor: Victor (com o Claude, sessão de brainstorming) · Status: rascunho para aprovação

## 1. Intenção

O site já está em produção (`https://creatorstaffy.com.br`) e o endereço `/entrar` é público. Dois objetivos, com o mesmo peso:

1. **A Vanessa consegue entrar sempre**, no iPhone e no iPad, sem depender do Victor.
2. **Ninguém além de quem tem acesso vê os dados dela.**

A Vanessa só passa a usar o app novo na virada (plano 10). Até lá, quem entra vê uma área mínima. As telas de verdade vêm nos planos 07b–07g.

## 2. Metas, não metas e antimetas

**Metas**
- Login por código de 8 dígitos enviado por e-mail (já decidido na spec da fase 1: link mágico não funciona no app instalado na tela inicial do iPad).
- Sessão longa: ela fica logada em cada aparelho até apertar "Sair".
- Captcha (Cloudflare Turnstile) exigido pelo Supabase em todo pedido de código.
- A tela dá a mesma resposta para qualquer e-mail (com ou sem conta).
- Sessão conferida no servidor em toda página de `/app`, além do redirecionamento que o proxy já faz.
- O parâmetro `volta` só aceita caminhos dentro do próprio site.
- Área mínima em `/app`: nome da creator e botão "Sair".

**Não metas**
- Telas do Estúdio, revisão etc. (07b–07g).
- Manifesto de PWA, ícones e instalação na tela inicial (ficam para a virada, plano 10, ou para quando a primeira tela real precisar).
- Verificação em duas etapas por app autenticador (o código no e-mail já exige acesso ao e-mail dela; um passo a mais aumenta o risco de ela ficar presa do lado de fora). O MFA do projeto continua ligado no Supabase, só não é usado.
- Cadastro, convite ou recuperação de conta pela tela (contas são criadas pelo Victor no painel, com "Auto Confirm").
- Login por senha, Google, Apple etc.

**Antimetas (seria fracasso mesmo funcionando)**
- A Vanessa ficar sem conseguir entrar (código não chega, captcha trava, mensagem confusa) sem saber o que fazer.
- Qualquer pessoa conseguir ver dados de uma creator sem ser membro dela.
- A tela revelar se um e-mail tem conta.
- Depois do login, o app levar para fora do site (redirecionamento aberto).

## 3. Restrições

- Next.js 16 (App Router, `cacheComponents` ligado, `proxy.ts`), React 19, design system próprio (`app/src/design-system`), TDD com Vitest.
- Supabase Auth em staging (`ecmlotgcfqlusciwbpbz`) e prod (`muovitbutdkvkzlsuzwn`): cadastro desligado, código de 8 dígitos válido por 10 minutos, no máximo 1 código por minuto por e-mail (`max_frequency` 60s), 30 e-mails por hora no projeto, e-mail pelo Resend (`acesso@creatorstaffy.com.br`).
- Um único `supabase/config.jsonc` para os dois ambientes; valores que mudam por ambiente entram por `env(...)` na hora do `config push`.
- Segredos só no `_secrets/credentials.env` e no Vercel; nunca no código, no git ou no chat. A chave do site do Turnstile é pública; a chave secreta vai só para o Supabase.
- Cabeçalhos de segurança atuais (plano 04): `X-Frame-Options: DENY`, `Permissions-Policy` sem câmera/microfone/localização, sem CSP. O widget do Turnstile carrega script e iframe de `challenges.cloudflare.com`.
- Orçamento: plano grátis do Turnstile.

## 4. Abordagens consideradas

- **A. Pedido do código direto do aparelho, com o cliente Supabase do navegador (escolhida pelo Victor).** A tela chama `signInWithOtp` (com o token do Turnstile em `captchaToken`) e `verifyOtp` pelo `@supabase/ssr` do navegador; a sessão fica em cookies lidos também pelo servidor. É o caminho padrão do Supabase com Next.js e é o que as próximas telas (status ao vivo dos vídeos) vão usar. A mensagem igual para qualquer e-mail é garantida na tela; quem chamar o Supabase direto ainda distingue os casos, e o que segura isso é o captcha obrigatório no Supabase.
- **B. Pedido do código pelo nosso servidor (Server Actions).** A tela nunca vê a diferença entre e-mail com e sem conta, mas a proteção real é a mesma (o Supabase continua acessível com a chave pública, e o captcha é o que segura); todos os pedidos chegariam ao Supabase com o IP do Vercel, embaralhando os limites por IP; mais código. Descartada.
- **Tela pronta do Supabase (Auth UI).** Fora do design system e sem bons textos em português. Descartada.

## 5. O que foi decidido

**Fluxo (`/entrar`)**
1. Passo do e-mail: campo de e-mail, widget do Turnstile (modo gerenciado, que normalmente não pede interação) e botão "Enviar código".
2. Ao enviar: qualquer resultado que não seja falha de rede ou de captcha leva ao passo do código com a mesma mensagem: "Se esse e-mail tiver acesso, enviamos um código de 8 dígitos." Isso inclui o erro do Supabase para e-mail sem conta (cadastro desligado).
3. Passo do código: campo de 8 dígitos (teclado numérico, preenchimento automático de código do sistema), botão "Entrar", "Usar outro e-mail", "Reenviar código" liberado depois de 60 segundos (com contagem), aviso para olhar o spam e o contato `suporte@creatorstaffy.com.br`.
4. Código certo: vai para o `volta` validado ou, sem ele, para `/app`.
   - *Decisão do Claude (revisão do construtor):* a conferência do código (`verifyOtp`) roda no servidor, num Route Handler, que grava os cookies da sessão por `Set-Cookie`. Motivo: no Safari do iOS, cookie gravado por JavaScript dura no máximo 7 dias; se ela entrar e só voltar depois de uma semana, seria deslogada. O pedido do código (`signInWithOtp` com o captcha) continua no aparelho, como na abordagem A. O plano grátis do Supabase não tem limite de duração nem de inatividade da sessão; o plano confere isso no painel.
   - O app instalado na tela inicial (virada) guarda cookies separados do Safari: ela entra uma vez dentro dele em cada aparelho. Aceito.
5. Erros em português simples, dizendo o que fazer: código errado ou vencido; muitas tentativas (esperar); captcha falhou (tentar de novo); sem internet.
   - *Decisão do Victor:* quando o Supabase recusa o envio por limite (1 por minuto por e-mail ou 30 por hora no projeto), a tela mostra "Muitas tentativas. Espere alguns minutos e tente de novo.", no passo do e-mail. Isso pode revelar que o e-mail tem conta, mas só para quem passa pelo captcha a cada tentativa; em troca, a Vanessa nunca fica esperando um código que não foi enviado.

**Segurança**
- Turnstile exigido pelo Supabase (`auth.captcha` com `provider = "turnstile"` e `secret = env(...)`), nos dois ambientes.
- `volta` aceito só se for um caminho interno: começa com `/`, não com `//` nem `/\`; qualquer outra coisa vira `/app`.
- Layout de `/app` confere o usuário no servidor e redireciona para `/entrar` se não houver sessão; o proxy continua renovando a sessão e redirecionando.
- "Sair" encerra a sessão naquele aparelho e volta para `/entrar`.
- Usuário logado que abre `/entrar` vai direto para `/app`.
- Nada de e-mail ou código nos logs.

**Boas práticas de segurança (pedido do Victor: seguir todas)**
- *Injeção de SQL:* nenhuma consulta montada com texto. Todo acesso ao banco passa pelo supabase-js (consultas parametrizadas pela API) e pelo RLS; nada de `rpc` com SQL dinâmico. As regras de acesso do plano 03 já têm testes no Postgres.
- *Validação de entrada:* e-mail e código validados com Zod no aparelho e de novo no servidor (o código: exatamente 8 dígitos; o e-mail: formato e tamanho máximo). O `volta` passa pela validação de caminho interno.
- *Limites de tentativa:*
  - Supabase: 1 código por minuto por e-mail, 30 e-mails por hora no projeto, 30 conferências de código a cada 5 minutos por IP, 30 pedidos de login por 5 minutos por IP.
  - Turnstile obrigatório em todo pedido de código.
  - A conferência do código roda no servidor, então para o Supabase todos os pedidos vêm do IP do Vercel. Por isso o nosso Route Handler precisa de limite próprio por IP de quem acessa e por e-mail (o plano escolhe o mecanismo: regra de limite do firewall do Vercel ou contagem no Postgres), para ninguém tentar adivinhar o código de 8 dígitos e para um ataque não bloquear a Vanessa.
- *Pedidos forjados (CSRF):* o Route Handler aceita só `POST` com JSON e confere o cabeçalho `Origin` contra o domínio do site.
- *Cookies da sessão:* `Secure`, `SameSite=Lax`, gravados pelo servidor; nenhum token em `localStorage`.
- *Cabeçalhos:* os do plano 04 continuam; a `/entrar` ganha uma política de conteúdo (CSP) que só libera o próprio site, o Supabase e o `challenges.cloudflare.com` do Turnstile.
- *Mensagens e logs:* erros genéricos para o usuário; nos logs, nada de e-mail, código ou token (o logger já mascara por padrão; o plano confere com teste).
- *Segredos:* a chave secreta do Turnstile só no Supabase (`env(...)` no `config push`); o `check:bundle` continua garantindo que nenhuma chave secreta vai para o navegador.
- *Dependências:* `npm audit` sem falhas altas ou críticas no CI.

**Área mínima (`/app`)**
- Mostra o nome das creators ligadas ao usuário (tabelas `creators` e `membros`, que já existem com RLS desde o plano 03; um usuário pode ter vínculo com mais de uma creator) e o botão "Sair". Hoje cada um de vocês tem um vínculo só (Vanessa `dona`, Victor `operador`). Nenhuma migração nova.
- Usuário logado sem nenhum vínculo vê uma mensagem pedindo para falar com o suporte, sem dado nenhum.

## 5b. Mudanças depois da revisão final (30/11)

- Código com **8 dígitos** (decisão do Victor): quem tenta adivinhar chamando o Supabase direto, sem a nossa tela, só pega o limite do Supabase; 8 dígitos tornam isso inviável.
- Captcha também na conferência do código, conferido no servidor (`TURNSTILE_SECRET_KEY` no Vercel); limites: 20 por IP, 5 por e-mail + IP e 30 por e-mail a cada 10 minutos.

## 6. O que fica para quem construir

- Estrutura de componentes e arquivos; como carregar o widget do Turnstile (script oficial ou biblioteca pequena).
- Chaves do Turnstile por ambiente: proposta de um widget real para `creatorstaffy.com.br` e `mirandalabs.vercel.app` (prod) e as chaves de teste oficiais do Cloudflare para local, preview e staging. O Victor cria o widget no painel do Cloudflare (ação de conta, com aprovação).
- Mapeamento exato dos códigos de erro do Supabase para as mensagens.
- Como o layout de `/app` lê a sessão sem brigar com o `cacheComponents` (ex.: `Suspense` ou `connection()`).
- Testes: unidade para a validação do `volta` e o mapeamento de erros; componentes com o cliente Supabase simulado; teste manual em produção feito pelo Victor (entrar e sair no iPhone e no iPad, código no e-mail, e-mail sem conta).
