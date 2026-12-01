# Creator Staffy — plano 05: backup e migração dos dados do protótipo

Data: 30/11/2026 · Autor: Victor (com o Claude, sessão de brainstorming) · Status: rascunho para aprovação (revisão do construtor feita)

## 1. Intenção

A Vanessa usa hoje o CreatorOS Estúdio (artifact no claude.ai). Antes da virada (plano 10), tudo o que ela tem precisa estar no Supabase, **sem perder nada**, para o app novo abrir com o histórico dela. Este plano faz o backup, escreve uma importação que pode rodar quantas vezes for preciso, ensaia no staging com relatório de contagens e, com aprovação do Victor, importa em produção. O protótipo segue no ar e em uso; o que ela fizer depois entra como diferença no dia da virada, rodando a mesma importação de novo.

## 2. Metas, não metas e antimetas

**Metas**
- Backup completo e imutável das fontes em `creatorstaffy/dados/` (fora do git).
- Importação idempotente: rodar de novo atualiza, nunca duplica.
- Prova antes de tocar em ambiente real: o SQL gerado roda no Postgres de teste (embutido) com as migrações e regras do Supabase.
- Aplicação em uma transação única por ambiente (tudo ou nada).
- Relatório: contagem por fonte × tabela, e amostras de campos (edições, motivos, versões, status, cronômetros).

**Não metas**
- Vídeos e capas (arquivos): ficam no plano 06, que cria o R2. Aqui só guardamos a referência ao arquivo de origem (nome do arquivo e o endereço do blob no artifact).
- Telas que mostram esses dados (planos 07b–07g).
- Exportar o armazenamento local do iPad (ver seção 3).

**Antimetas**
- Qualquer dado do protótipo sumir ou mudar de sentido na importação (status trocado, edição perdida, versão de texto errada).
- Importação pela metade num ambiente real.
- Mexer na pasta `creatoros` (somente leitura) ou no protótipo.
- Dado da Vanessa aparecer para outra creator (todas as linhas com o `creator_id` dela).

## 3. Decisões do Victor

- Abordagem **A** (seção 4).
- A fonte dos dados da nuvem é o backup `creatoros/dados/backups/creatoros-backup-nuvem_20261130-230433.json` (142 documentos: sessoes 16, posts 108, producao 3, agenda 7, amostras 7, roteiros 1), já copiado para `creatorstaffy/dados/backup-artifact-20261130/` (hash conferido). O armazenamento local do iPad (lista de excluídos `cos_excluidas_v1` etc.) **não** é exportado. Efeito aceito: algum item que ela excluiu no iPad pode reaparecer; ela exclui de novo.
- Para a virada, o mesmo fluxo roda com um backup novo.
- **Até a virada, ninguém mexe nos dados da Vanessa no app novo** (testes de tela usam dados de teste no staging). Por isso, ao rodar de novo, o protótipo manda: as linhas importadas são atualizadas pelo backup novo, e o que tiver sumido do backup novo recebe `deleted_at` (exclusão lógica), com a lista no relatório. Nada é apagado de verdade.

## 4. Abordagens

- **A. Script TypeScript gera um arquivo SQL; o SQL é testado no Postgres embutido e aplicado em transação única (escolhida).** Prova tudo antes de encostar no staging; tudo ou nada; as regras de acesso valem no teste. Custo: o Victor roda um comando a mais no Mac.
- **B. Script grava direto pela API do Supabase.** Só testável contra o staging; falha no meio deixa metade; a chave secret passa por cima do RLS o tempo todo. Descartada.
- **C. Script Python no worker.** Mistura migração com o worker de vídeo; a curadoria (JSON) é mais natural em TypeScript. Descartada.

## 5. Fontes (somente leitura)

1. **Backup da nuvem** (acima): `sessoes`, `posts`, `producao`, `agenda`, `amostras`, `roteiros`.
2. **Curadoria embutida no HTML** `creatoros/CreatorOS Estúdio.html`, no `<script id="cos-data">`: `produtos` 18 (com roteiro completo), `videos` 1.311, `catalogo` 513, `creators` 13, `insights`, `templates` 25, `ctax` 8, `modulos_base`, `curtos_base`, `formatos` 11, `exemplos`.
3. **SQLite** `creatoros/dados/creatoros.db`: `produtos` 49, `videos` 185 (desempenho dos vídeos dela), `gmv` 56, `comentarios` 415, `respostas_roteiro` 9, `agenda` 14.
4. **Documentos** `creatoros/perfis/creator-principal/`: `perfil.md`, `caderno-de-aprendizados.md` e a pasta `desempenho/` (análises e TSVs).

Todas são copiadas para `creatorstaffy/dados/backup-<data>/` com um `manifesto.json` (arquivo, bytes, sha256) antes de qualquer importação; o script lê só dessa cópia.

## 6. Destino (decidido)

- Tudo com o `creator_id` da creator de handle `vanessalopess009`, achado por subconsulta no próprio SQL (o mesmo arquivo serve para staging e prod). Se ela não existir no ambiente, a transação falha logo no começo.
- Idempotência pelas colunas `legado_id` que o schema já tem (`UNIQUE (creator_id, legado_id)`): `INSERT … ON CONFLICT (creator_id, legado_id) DO UPDATE` nas tabelas mutáveis; em `eventos` (imutável), `ON CONFLICT DO NOTHING`. `legado_id` = id do protótipo (ou uma chave estável derivada, ex.: `<sessao>:edicao:<n>`).
- Mapeamento principal:
  - `DATA.produtos` + produtos criados por ela (`roteiros` da nuvem) + `produtos` do SQLite → `produtos` (slug = id do protótipo; `curadoria_profunda` quando vier de `DATA.produtos` com curadoria) e `roteiros` (conteúdo no formato `{hist, i}` do protótipo).
  - `amostras` → `amostras`; `agenda` (nuvem) → `agenda`.
  - `sessoes` → `sessoes` (`roteiro`, `config`, `tempos` em JSONB, status preservado); `producao` → dentro da sessão correspondente (`config.producao`: status, n_videos, mapa de vídeos e capas, arquivado).
  - `posts` → `videos` (textos `{hist, i, alts}`, status, `tempo_revisao_ms`; referência do arquivo de origem em um campo de legado até o plano 06).
  - `edicoes` de sessões e posts → `eventos` (um por edição, com antes/depois, ação e horário original).
  - Curadoria global (`videos`, `catalogo`, `creators`, `insights`, `templates`, `ctax`, `modulos_base`, `curtos_base`, `formatos`, `exemplos`) → `referencias` com `creator_id` nulo.
  - `perfil.md` e `caderno-de-aprendizados.md` → `dna_docs` (tipos `perfil` e `caderno`).
- **Tabelas novas** (migração deste plano, com RLS no mesmo padrão do plano 03 e testes): desempenho dos vídeos dela (`desempenho_videos`), `gmv`, `comentarios` (autor só em hash, como no SQLite), `respostas_roteiro`, e um lugar para os arquivos de `desempenho/` (análises).
- Datas: epoch em ms do protótipo e textos de data do SQLite viram `timestamptz` (fuso de São Paulo quando a data não tiver fuso).

## 6b. Respostas da revisão do construtor (decisões do Claude, conferidas nos dados)

- **Data original das edições:** o gatilho `eventos_data` passa a manter o `criado_em` informado só quando quem insere é o próprio banco (papel `postgres`, que é quem aplica a importação) e a linha tem `legado_id`; para o app (`authenticated`, `service_role`) continua forçando `now()`. Migração com teste.
- **Sessões, posts e produção:** conferido no backup: os 108 posts e os 3 registros de `producao` apontam para sessões que existem (por id). O gerador falha se aparecer um que não aponte, em vez de inventar sessão.
- **Produtos:** não há sobreposição entre as fontes (0 ids em comum entre `DATA.produtos` e o SQLite; o SQLite usa o id numérico do TikTok Shop). Chave = id do protótipo como `slug` e `legado_id`. Se um id aparecer em mais de uma fonte, vale a ordem: roteiro editado por ela (nuvem) > curadoria (`DATA.produtos`) > SQLite, e o que perder fica em `dados.fontes`. Os 18 vídeos de desempenho sem produto ficam com `produto` nulo.
- **Agenda do SQLite** (14 linhas, dias "1" a "5", um plano antigo sem datas): não vira `agenda`; entra como documento de legado (abaixo).
- **Valores fora das regras do banco:** conferido: status de sessões (sem regra no banco), posts (`aprovado`, `pendente`) e amostras (`tenho`) cabem. `curtos_base` ganha o tipo `curto_base` em `referencias` (migração). Qualquer valor que não caiba faz o gerador parar com a lista, para decidir antes de importar.
- **`dna_docs` ao rodar de novo:** conteúdo igual ao da última versão → nada; diferente → nova versão.
- **Tabelas de desempenho:** `desempenho_videos` (os 185 vídeos publicados dela, chave = id do TikTok, ligados a `produtos` pelo id do TikTok Shop quando houver), `gmv`, `comentarios` e `respostas_roteiro`, sem ligação com `videos` (que são os cortes gerados pelo app). Os arquivos de `desempenho/` (análises e TSVs) e a agenda antiga entram como estão numa tabela `documentos_legado` (caminho, tipo, conteúdo, sha256).

## 7. Fluxo

1. `npm run migracao:backup` copia as fontes e escreve o manifesto.
2. `npm run migracao:gerar` lê a cópia e escreve `dados/migracao/importacao-<data>.sql` + `relatorio-esperado.json` (contagens por fonte).
3. Testes: o SQL roda no Postgres embutido com o calço e as migrações, duas vezes seguidas (a segunda não muda nada), e confere contagens, amostras de campos e que uma creator de teste não vê nada da Vanessa.
4. Staging: o Victor aplica o SQL (comando dado pelo agente, conexão direta com a senha do `credentials.env`) e roda a consulta do relatório; o agente compara com o esperado.
5. **Aprovação do Victor** e o mesmo em prod.

## 8. O que fica para quem construir

- Estrutura do script e dos arquivos (dentro do monorepo, fora do `app/` se fizer sentido).
- Biblioteca para ler o SQLite no Node e para executar o SQL no Mac (cliente `pg` com a URL de conexão, ou o CLI do Supabase).
- Formato exato do relatório (JSON + resumo legível).
- Detalhes de mapeamento de campos menores e de status não listados acima, sempre preservando o valor original em JSONB quando não houver coluna.
