# 16 — Controle de amostras (prazo de 14 dias do TikTok)

Data: 06/12/2026 · Branch: `amostras-16` · Aprovação: Victor (abordagem A)

## Por que

Quando a Vanessa recebe uma amostra de uma loja pelo TikTok Shop, ela tem **14 dias a partir do recebimento** para
postar um vídeo do produto ou fazer uma live com ele; perder o prazo gera punição no programa de amostras. Hoje
isso fica na memória dela. Sucesso = nenhum prazo perdido sem aviso antes, e, com o tempo, o histórico de quanto
ela leva entre receber e postar ("tempos e movimentos" — Victor).

(Fontes públicas, EUA/Reino Unido: vídeo com o produto linkado que fique no ar ≥ 3 dias, ou live ≥ 10 min com o
produto fixado. Isso é informação para ela; o app não confere o que ela postou no TikTok.)

## Metas

1. **Situação da amostra por produto**, escolhida ao criar o produto (nas duas criações: `/app/produtos/novo` e
   produto novo dentro da sessão) e mudável na página do produto:
   - **Recebi** + data de recebimento (vem com hoje, editável) → começa a contagem;
   - **Ainda não recebi** → sem contagem; ao chegar, ela toca "Recebi" e informa a data;
   - **Produto antigo** → sem contagem.
   Produtos que já existem entram como **antigo** (nenhum alerta antigo dispara de surpresa).
2. **Prazo:** vence em `recebido_em + 14 dias` (dias corridos, fuso America/Sao_Paulo). Ex.: recebeu 06/12 → vence
   20/12. O 14 fica num lugar só (padrão do campo), fácil de mudar.
3. **Cumprir:** na página do produto, botões **"Postei vídeo"** e **"Fiz live"**, com data editável (vem com hoje).
   Pode registrar mais de uma vez (histórico). Também conta como cumprido, sozinho, qualquer vídeo daquele produto
   que ela marcou como **postado** na revisão do app (`videos.postado_em`, vídeo de sessão do produto) com data ≥
   recebimento. Registro manual pode ser desfeito (toque errado).
4. **Alertas no celular** (push que já existe), uma vez cada, para donas e operadores da creator (como "vídeos
   prontos"): faltando **5 dias**, faltando **3 dias** e **no último dia** ("Último dia para o vídeo ou a live do
   <produto>"). Saem a partir das **10h** (horário de Brasília) do dia certo. Cumpriu → nenhum alerta mais.
   Venceu sem cumprir → nenhum alerta depois; o produto fica "vencido" em vermelho até ela marcar.
5. **Aba Produtos:** filtro **[Todos] [Amostras]**. Em "Amostras", só produtos com amostra, nesta ordem:
   vencidos (mais antigo primeiro) → em contagem (vence antes primeiro, com "faltam N dias · dd/mm") → "ainda não
   recebi" → cumpridos (com "vídeo em dd/mm (N dias)") → antigos. Cores: vencido vermelho, ≤ 3 dias laranja,
   ≤ 5 dias amarelo, resto neutro (tokens do design system).

## Fora do escopo

- Conferir no TikTok se o vídeo/live aconteceu ou ficou 3 dias no ar.
- Amostras reembolsáveis (meta de vendas), pedidos de amostra, integração com a API do TikTok.
- Tela de análise dos tempos (fica para depois; os dados ficam guardados agora).

## Anti-metas

- Alerta repetido ou alerta de produto já cumprido / antigo.
- Alerta disparando para produtos antigos logo depois da migração.
- Ela ter que marcar duas vezes um vídeo que já marcou como postado no app.

## Restrições

- Backup completo do banco antes da migração; staging (`supabase db push --remote` no projeto de staging) antes de
  prod. Victor roda push, `db push` e deploy. Segredos só no ambiente.
- RLS: tudo por creator, como `amostras`/`produtos` hoje; registros do que foi avisado em `privado` (fora da Data
  API), como `privado.avisos_enviados` e `privado.avisos_job`.
- Alertas saem pelo disparo de cada minuto que já existe (pg_cron → `/api/avisos/disparar` → `deps.disparar`),
  ao lado de `disparar` (agenda) e `dispararJobs`.
- **Toda mudança de tela passa por staging + Taste Skill** (`npx skills add Leonxlnx/taste-skill`) em 390/834/1280,
  claro e escuro, antes do merge (etapa que existia na fase 07 e voltou a ser obrigatória). `npm run build` no Mac
  antes do push.
- PostgREST devolve no máximo 1000 linhas: consultas de lista usam `lerTudo`.

## Abordagens consideradas

- **A) Colunas novas em `amostras` + tabela de registros (escolhida).** Ordenar por vencimento e guardar o
  histórico ficam simples e consultáveis; "postado no app" é calculado na leitura (sem cópia para sincronizar).
  Custo: migração (backup, staging, prod).
- B) Tudo em `amostras.dados` (jsonb): sem colunas novas, mas ordenar/filtrar/histórico frágeis.
- C) Prazos como eventos da Agenda: reaproveita a tela, mas mistura gravar com prazo e não sabe "cumprido".

## O que já está decidido sobre o como

- `amostras` ganha: `controle` (`'prazo' | 'aguardando' | 'antigo'`, existentes = `'antigo'`), `recebido_em date`
  (obrigatório quando `controle = 'prazo'`), `prazo_dias int NOT NULL DEFAULT 14`. A coluna `status`
  (`tenho/pedi/quero`) continua como está (usada pelas telas atuais): "Recebi" grava `tenho`, "Ainda não recebi"
  grava `pedi`.
- Produto sem linha em `amostras` (ex.: criado antes) aparece como antigo; ao escolher uma situação na página do
  produto, a linha é criada.
- Tabela nova `public.amostra_entregas` (id, creator_id, produto_id, tipo `video|live`, feito_em date, criado_por,
  created_at, deleted_at) com RLS igual às demais.
- Tabela `privado.avisos_amostra` (amostra_id, marco `5|3|0`, enviado_em) com PK (amostra_id, marco): o aviso sai
  uma vez (mesmo padrão de `avisos_job`). Uma função SQL (SECURITY DEFINER, só service_role) devolve as amostras
  com aviso devido hoje: `controle = 'prazo'`, não cumpridas (sem entrega manual e sem vídeo postado ≥ recebimento),
  `vencimento − hoje ∈ {5, 3, 0}`, hora local ≥ 10h, ainda sem registro daquele marco.
- Cálculo de situação/dias/ordem numa função pura em `lib/produtos/` (testada sem banco), usada pela lista e pela
  página do produto.

## Uma amostra = um produto (Victor, 06/12)

Ela pode receber 2ª, 3ª… amostra do mesmo produto, e cada leva exige conteúdo. Como no TikTok, cada amostra vira
**um produto novo no app**, sem ligação com o anterior. Portanto **um prazo por produto**: `amostras` tem no máximo
uma linha ativa por produto (índice único em `(creator_id, produto_id)` onde `deleted_at IS NULL`), sem ciclos.

## Decisões minhas (após a checagem do construtor; Victor confere)

- **Registro manual com data antes do recebimento não conta** — mesma regra do vídeo postado no app (≥ recebimento).
- **Migração dos estados de hoje:** `tenho` → `antigo`; `pedi` → `aguardando` (sem contagem, então sem alerta);
  `quero` → fica fora do filtro Amostras (não é amostra recebida nem pedida). "Produto antigo" grava `status =
  tenho`. Produto sem linha em `amostras` aparece no fim do filtro como antigo.
- **Cumprido com atraso:** se a primeira entrega vem depois do vencimento, o produto vira "cumprido com atraso" (some
  o vermelho; rótulo "vídeo em dd/mm · N dias, com atraso") e fica junto dos cumpridos. Os dados ficam para a
  análise dos tempos.
- **Corrigir a data de recebimento** recalcula prazo e situação na hora; marco de alerta já enviado não volta a
  sair (o registro é por amostra e marco).

## Deixado para o construtor

- Componentes e textos finais dos botões e do filtro (dentro do design system; o Taste confere).
- Se "desfazer" um registro manual é botão ou toque longo.
- Mensagem exata do push dos marcos 5 e 3 (ex.: "Faltam 5 dias para o vídeo ou a live do <produto>").
