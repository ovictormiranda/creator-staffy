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

## Arquivos (R2)
Envio: aparelho → `/api/upload/iniciar` (sessão, papel, tipo e tamanho conferidos; chave gerada no servidor; bruto criado pela chave secret) → partes de 64 MiB direto ao R2 por links de 15 min (4 ao mesmo tempo, retomada pelo `estado`) → `/api/upload/concluir` confere o tamanho no R2 (diferente = `falhou` e objeto apagado). Leitura: `/api/media/*` lê com o RLS (de outra creator = 404) e redireciona para link de 1 hora. Lixeira: `na_lixeira_em` no vídeo, bruto ou sessão; a rotina diária apaga do R2 só depois de 30 dias na lixeira (`arquivos_para_apagar`, `marcar_arquivo_apagado`, só `service_role`). Detalhes: `superpowers/specs/2026-12-01-06-r2-design.md`.

## Estúdio e agenda
Compromissos guardam uma regra de repetição (subconjunto de RRULE) e as exceções por ocorrência; a tela expande no fuso de São Paulo (`lib/agenda/recorrencia.ts`) e junta as gravações antigas do protótipo sem duplicar (`periodo.ts`). Visibilidade por tipo no RLS. Avisos: `pg_cron` (Supabase) chama `/api/avisos/disparar` a cada minuto; cada aviso é registrado antes de sair (`registrar_aviso`) e vai por Web Push só para quem criou. Feed .ics por token, só de ida. Frase do dia por creator e dia (IA para frases sem autor e aplicações; versículos de lista fixa). Detalhes: `superpowers/specs/2026-12-02-07b1-estudio-agenda-design.md`.

## Preparação da gravação
A sessão fica no formato do protótipo (`sessoes.config/roteiro/tempos`); a tela trabalha com ela "plana" e um redutor de ações (`lib/preparacao/acoes.ts`), com as regras do plano portadas do protótipo e conferidas contra ele em testes "dourados" (`__dourado__/prototipo.cjs`). Salvamento automático (~1 s, `useSalvamento`): a sessão inteira vai para `salvar_sessao`, que só grava se a versão (`updated_at`) for a que a tela tem, junto com os eventos do DNA; em conflito, a tela pega a versão nova e reaplica as ações ainda não salvas. `preparar_sessao` liga a sessão à gravação da agenda (ou à ocorrência, nas que se repetem) com trava, sem duplicar. ✨ IA em `/api/ia/<tipo>` (gancho, módulo, CTA, roteiro): prompt montado no servidor, limite de 30 pedidos por hora por pessoa (`registrar_pedido_ia`). Produto sem roteiro ganha um do parecido, da IA ou do banco do nicho. Detalhes: `superpowers/specs/2026-12-02-07b2-preparacao-design.md`.

## Gravação e envio do bruto
Depois da preparação, a sessão segue as etapas do protótipo (`pronto` → `gravando` → `bruto` → `gravado`); o salvamento com versão só mexe nas etapas até `bruto` (qualquer uma delas, porque junta as ações de ~1 s) e uma versão velha vira conflito (a tela reaplica só o que ainda vale). A tela busca a versão nova a cada 5 s (marcações do iPad aparecem no iPhone). O envio do bruto usa a fila do app (`lib/preparacao/envios.ts`, um arquivo de cada vez, fora da tela, com a retomada do plano 06); "Mandar para edição" (`mandar_para_edicao`) cria um pedido por sessão. O worker do Mac (08a, abaixo) pega o pedido; o operador ainda pode baixar os brutos em Acervo › Brutos › Detalhes técnicos (07h) e marcar como editado (`marcar_editado`) quando a edição automática precisa de ajuda. Detalhes: `superpowers/specs/2026-12-02-07c1-gravacao-envio-design.md`.

## Decisões
- Monorepo simples: `app/` (npm), `worker/` (uv), `supabase/`, `docs/`.
- Banco acessado por **supabase-js + migrações SQL (Supabase CLI) + tipos gerados**, sem ORM, para o RLS valer em toda leitura. *Desvio do prompt 11 do vibe-coding-toolkit, que sugere Drizzle.*
- Hospedagem no **Vercel** (projeto `mirandalabs`, time miranda-labs), no domínio `creatorstaffy.com.br` (DNS no Cloudflare). Site público (`/`, `/contato`, `/privacidade`, `/termos`) estático; `/auth/tiktok/callback` mostra o código do TikTok para o desenvolvimento. *Desvio do guia de deploy do curso, que sugere DigitalOcean App Platform.*
- Fila de processamento = tabela `jobs` no Postgres (`claim_job()` com `FOR UPDATE SKIP LOCKED`).
- Worker com pipeline fixo e o Claude (API) só nos pontos de decisão, com JSON validado.
- Transcrição pelo Whisper dentro do worker (faster-whisper large/small), igual no Mac e na nuvem.
- Ambientes: Supabase staging + prod; um bucket R2 por ambiente.
- Variáveis validadas com Zod em tempo de requisição; build sem credenciais; `check:bundle` garante que nenhum segredo vai para o navegador.

### Teste do aparelho (07c0)

Mais → "Testar meu aparelho" (`/app/mais/aparelho`) mede no próprio celular a câmera frontal (o máximo que ela entrega), grava uma amostra de 10 s (formato, resolução real e taxa; a amostra não sai do aparelho) e abre a janelinha flutuante (vídeo em picture-in-picture desenhado num canvas) para a pessoa conferir se ela fica por cima do app Câmera. O resultado vai para `testes_aparelho` (cada pessoa grava o próprio; o operador da creator lê todos, em Mais → "Testes dos aparelhos"). As regras ficam em `lib/aparelho/capacidades.ts` — inclusive `jeitosDeGravar`, que o 07c2/07c3 usam para só oferecer os jeitos que o aparelho aguenta. Câmera e microfone só são liberados dentro de `/app` (`Permissions-Policy`); no resto do site continuam bloqueados. Detalhes: `superpowers/specs/2026-12-02-07c0-teste-aparelho-design.md`.

### Gravar pelo app (07c2)

Em "Como você vai gravar?", quando o aparelho tem câmera, gravador e armazenamento do app (OPFS), aparece "Gravar pelo app" ao lado do jeito de sempre. A escolha vale para aquele aparelho (`lib/gravacao/jeito.ts`, sessionStorage): o iPhone grava pela câmera enquanto o iPad segue com o roteiro para consultar. A tela de gravação (`sessao/_componentes/gravar/`) abre a câmera frontal no máximo que o aparelho der e mostra o roteiro num bloco arrastável, com o texto parado (fala e ação) ou o teleprompter, e setas de cenário, parte e take na ordem do plano (`lib/gravacao/navegacao.ts`). Cada tentativa é escrita no OPFS em pedaços de 1 s enquanto ela grava (`guarda.ts`, `camera.ts`). Ao parar, o servidor registra o bruto como "enviando" com a marca em `meta.take` (`upload/iniciar` aceita a etapa `gravando` e o campo `take`), e a fila do 07c1 sobe o arquivo retomando esse bruto (`registro.ts`). A fila pausa enquanto um take é gravado. O arquivo só sai do aparelho depois de enviado. "Essa é a boa" (`sessao/boa`) deixa uma tentativa boa por take e marca o take como feito; descartar um take já enviado o manda para a lixeira (`sessao/lixeira`). O plano 08 lê `meta.take` para cortar. Detalhes: `superpowers/specs/2026-12-02-07c2-camera-no-app-design.md`.

10 (05/12): para ela não errar o toque, o cenário fica no topo da tela ("◀ Cenário N ▶"), take anterior, parte e próximo numa barra própria acima da base (`gravar/Navegacao.tsx`, apagados enquanto grava, acima do bloco), todos com 44 px e 12 px de espaço. O bloco ficou só com o texto, Parado / Teleprompter e as lupas de tamanho (6 tamanhos, `lib/gravacao/tamanho.ts`, `cs-bloco-tam`). Detalhes: `superpowers/specs/2026-12-05-10-gravacao-espaco-design.md`.

Brutos nunca são apagados sozinhos (decisão de 03/12): quando o espaço no R2 estiver enchendo, a dona é avisada e aceita a exclusão de cada bruto (07d, abaixo).

## Revisão, vídeos e espaço (07d)

- **Revisão** (`sessao/_componentes/revisao/`): com vídeos editados, a sessão `gravado` mostra "Iniciar revisão" (`iniciar_revisao`: `validando`, `tempos.val_ini`). Cada vídeo tem player, headline/legenda/hashtags com versões (◀, Trocar ▶, Editar, ✨ IA, Copiar; regras portadas do protótipo em `lib/revisao/regras.ts`), "Salvar no iPhone", "Copiar legenda + hashtags", Aprovar/Reprovar (motivo obrigatório)/Voltar para pendente. Cada mudança vai na hora por `POST /api/videos/<acao>` (`revisar_video`, `textos_video` grava só o campo e o evento) numa fila em ordem; falha mostra "não salvo · Tentar de novo". O tempo em cada vídeo soma em `tempo_revisao_ms`. "Concluir revisão" (`concluir_revisao`) leva a `validado` com as contagens. ✨ IA usa o modelo dos itens e conta no limite de 30/h (`registrar_pedido_ia`, tipo `texto_video`).
- **Salvar no iPhone** (`lib/revisao/salvar.ts`): vídeo editado abre o menu de compartilhar com o arquivo (`navigator.share`, "Salvar vídeo" vai para as Fotos); se o Safari recusar por demora do download, o próximo toque abre na hora. Sem o menu, e sempre para brutos, baixa pela rota de mídia (`?baixar=1`, o bruto vai para o app Arquivos).
- **Aba Vídeos** (`/app/videos`, virou Acervo › Editados no 07h): aprovados por gravação, filtros Não postados/Postados/Todos, "Postei" com a data (`postar_videos`, meio-dia de Brasília), trocar/desmarcar, "Marcar todos como postados".
- **Estúdio**: aviso fixo de espaço acima de 80% (os contadores mudaram no 07h, abaixo).
- **Espaço**: a rotina de limpeza (`/api/cron/limpeza`) também mede o bucket (`listarTamanhos`, total e por `c/<creator>/`, em `espaco_uso`) e, acima de 80% de `LIMITE_ESPACO_GB`, manda push para a dona de cada creator com brutos liberáveis (`donas_com_liberaveis`, só service_role), no máximo uma vez por semana (`creators.aviso_espaco_em`). `/app/espaco` lista os liberáveis (`brutos_liberaveis`: sessão `validado`, sem vídeo pendente/reprovado, pedido de edição `pronto`), com "Salvar no iPhone" por bruto; só a dona marca e confirma (`liberar_brutos` → lixeira, removido do R2 em 30 dias). O operador só lê. Detalhes: `superpowers/specs/2026-12-03-07d-revisao-videos-design.md`.

## Acervo (07h)

- **Aba Acervo** (`/app/acervo`, o antigo `/app/videos` redireciona): carrega tudo da creator de uma vez (`lib/acervo/consultas.ts`, RLS) e filtra no app; parte, filtro, busca e período ficam na URL (`history.replaceState`). Regras puras em `lib/acervo/regras.ts` (estado da gravação, edições, contadores, período, painel).
- **Painel**: números do período (dia, semana seg–dom, mês, de–até; fuso de Brasília) e gráficos em SVG próprio (`Graficos.tsx`, uma cor, com "Ver números"). Aprovação = aprovados ÷ (aprovados + reprovados) dos vídeos editados no período.
- **Brutos**: uma linha por gravação com os arquivos (takes do app agrupados) e o estado (Falta enviar, Pronto para editar, Em edição, Editado, Precisa de ajuda). "Editar de novo" pede confirmação e motivo e chama `reeditar_sessao` (novo job com `jobs.motivo`, evento `reeditar`, sessão volta a `gravado`; o cronômetro da revisão soma, porque o tempo parado vira pausa e `iniciar_revisao` mantém `val_ini`). O operador vê "Detalhes técnicos" (log, barrados, pedido/montagem, baixar, marcar como editado) — o antigo "Brutos para editar" do Mais.
- **Editados**: cada vídeo sabe a edição (`videos.job_id`, gravado por `publicar_videos`; os antigos ganharam o job `pronto` mais recente). Grupos "Edição N" por gravação; filtros Para revisar / Não postados / Postados; "Revisar esta edição" abre a sessão em `?edicao=<job|sem-job>` (`videosDaSessao` + `abrirEdicao`).
- **Estúdio**: 4 contadores fixos (Falta enviar, Em edição, Para revisar, Falta postar), sempre com link para o Acervo filtrado. O aviso "precisa de ajuda" do operador abre `Acervo › Brutos › Ajuda`.

## Worker de edição no Mac (08a)

`worker/` (Python 3.12, uv) roda pelo launchd (`worker/scripts/instalar.sh`). Laço (`laco.py`): sinal de vida a cada minuto (`worker_sinal`), `claim_job` a cada 15 s (devolve à fila, sem contar tentativa, o que estava com worker sem sinal há 15 min; devolve ao próprio worker o job que ele já tinha). Um job (`job.py`) passa pelas etapas `baixar → transcrever → segmentar → planejar → montar → conferir → textos → publicar`, cada uma marcada em `WORK_DIR/<job>/estado.json` (retomar não refaz) e em `jobs.etapa`/`jobs.log` (o app mostra "Editando: …").

- **Entrada:** bruto longo com as palavras faladas (`segmentar.py`, porta do `seg.py` com as regras dos ajustes manuais) e/ou takes do app com `meta.take` (`takes.py`); o mesmo item nos dois vira um só.
- **Bordas, plano e render:** `apertar.py` (padrão de corte dela, ≤ 0,07 s), `cenarios.py` (cor do fundo; dúvida → Claude), `planejar.py` (plan v3, semente = sessão), `render.py` (clips v3 + build v4, HEVC 5,8 Mbps, −14 LUFS, em paralelo).
- **Conferências (`conferir.py`, `conferir_job.py`):** sync (40/150 ms), desvio do áudio (15 ms), 1ª/última palavra (whisper small), folha de contato pelo Claude. Barrado não sobe; ≥ 80% de `nvid` → `pronto`, senão `precisa_ajuda` (os bons publicados assim mesmo).
- **Claude (`ia.py`, `decisoes.py`, `textos.py`):** JSON validado, 1 nova tentativa; escolha de take, pausa longa num trecho, cenários, folha de contato, textos (3 opções por campo, regras do protótipo, edições e reprovações dela). Custo em `jobs.custo_ia_usd`.
- **Publicação (`publicar.py` → `publicar_videos`):** finais e capas no R2, vídeos e fechamento do job numa transação só; o aviso fica em `privado.avisos_job` e sai pelo disparo de avisos de cada minuto (`lib/avisos/jobs.ts`): "Seus vídeos estão prontos" para a dona, "Sessão precisa de ajuda" para o operador. O Mac não chama o app.
- **Testes de referência:** `staffy-worker referencia <nome>` roda o pipeline nos brutos reais de `creatoros` (só leitura) e compara com o que ela aprovou.

Melhoria registrada para depois do teste da Vanessa: coerência da história na montagem (módulo que cita algo que não apareceu antes; repetir no corpo o que o gancho já mostrou). Detalhes: `superpowers/specs/2026-12-03-08a-worker-mac-design.md`.

## Vídeo único, avulso e ferramentas de ajuda (08b)

- **Um worker, um fluxo por tipo** (`worker/src/staffy_worker/fluxo.py`): normal, único e avulso só geram itens e plano diferentes; montar, conferir, textos e publicar são os mesmos, com três chaves (normalizar o áudio, conferir 1ª/última palavra, escrever textos).
- **Único** (`unico.py`): cenas de `config.beats` na ordem; take do app marcado com a cena (boa, senão a última) ou, no bruto longo, `decisoes.alinhar_cenas` (Claude aponta as frases da última tentativa / "essa é a boa"). Cena não achada: o vídeo sai com as achadas e fica barrado com "não achei a cena N".
- **Avulso** (`avulso.py`): pedido à risca — `cortes` (Claude escolhe as frases que ficam, nunca reordena), `audio` (−14 LUFS ou nível dela), `textos`, `curto` (`curtos.py`, porte do protótipo: trechos sem fala escolhidos pela imagem); observações vão para cortes e textos; o que não dá para fazer fica no log.
- **Barrado**: o worker sobe também os vídeos que não passaram (`status='barrado'` + motivo). Política `RESTRICTIVE` esconde de quem não é operador; gatilho impede a creator de mudar esse status; `/api/media` lê com o RLS dela.
- **Operador** (`/api/operador/{liberar,descartar,tentar}`, Acervo › Brutos › Detalhes técnicos e na sessão): `liberar_video` (vira pendente, aviso agrupado para ela, reabre a revisão somando o tempo), `descartar_video` (lixeira), `tentar_de_novo` (barrados para a lixeira, `jobs.rodada+1`; o worker usa a pasta `<job>-<rodada>` e recomeça do zero).


## Edição PRO e Edição PRO MAX (08c)

- **Nível no pedido:** `jobs.nivel` (`pro` padrão | `pro_max`), escolhido em "Mandar para edição" e em "Editar de novo" (`mandar_para_edicao(p_sessao, p_nivel)`, `reeditar_sessao(…, p_nivel)`; sem nível no editar de novo = o do último pedido). A tela mostra o tempo estimado de cada um (`lib/edicao/niveis.ts`: PRO 2,2 min por minuto de bruto, mínimo 10; PRO MAX 8, mínimo 40). Só a sessão normal escolhe; único e avulso vão como PRO. "PRO MAX" aparece na barra, nos Brutos e nos Editados.
- **Custo:** `jobs.custo_ia_usd` soma tudo (worker, revisor e agente); aparece nos Detalhes técnicos. `custo_ia_do_mes(creator)` (só operador) alimenta o cartão "Custo de IA" no Mais, contra `LIMITE_IA_MES_USD` (padrão 55). O worker imprime `ATENÇÃO: IA no mês…` no log quando passa. Ninguém é bloqueado.
- **PRO (worker):** fluxo normal em `normal.py`. Cenário sem "CENÁRIO" falado = ponto de virada no tempo (`cenarios.viradas`, programação dinâmica sobre as assinaturas em ordem). Etapa `revisar` (`revisor.py`, `ANTHROPIC_MODEL_REVISOR`): um Claude confere itens × transcrição × quadros e devolve incluir/descartar/retranscrever/cenário/tipo/grupo/juntar; tudo validado (id, tempo dentro do bruto, ≥ 0,5 s, cenário que existe), o que não confere vira aviso; sem resposta segue a lista original. `Item.grp` (assunto: nunca dois no mesmo vídeo) e `Item.anexo` (cola logo depois do dono; nunca sozinho).
- **Conferência de amostras:** `conferir.checar_amostras` compara os pacotes AAC × 1024 / taxa com a duração do vídeo de cada trecho (pega o pacote sobreposto do iPhone que o `checar_sync` não via).
- **Plano guardado:** `limpar` copia os `.json` de decisão para `WORK_DIR/_planos/<job>-<rodada>` (30 dias) antes de apagar a pasta do job.
- **PRO MAX (worker):** `promax/`. O worker baixa e transcreve; monta `WORK_DIR/_agente/<job>/` (brutos e wav por hard link, transcrição, `sessao.json`, `referencia/`) e roda o agente (`claude-agent-sdk`, CLI embutido, `ANTHROPIC_MODEL_AGENTE`) com `REGRAS_AGENTE.md` + o contexto da sessão. Sem shell: as ferramentas (`transcricao`, `retranscrever`, `quadros`, `energia`, `trecho`, `montar`, `conferir`, `capa`) são ferramentas MCP em processo com a pasta fixada pelo worker; escrevem só em `trechos/` e `entrega/`. Read/Write/Edit/Glob/Grep passam por um hook `PreToolUse` que resolve o caminho (sem `~`, `..`, link para fora) e deixa `brutos/`, `transcricao/` e `referencia/` só leitura (os brutos também ficam 0444). O CLI do SDK recebe cada segredo do ambiente vazio; só a chave da Anthropic. `staffy-worker ferramenta …` existe para testar à mão. Tetos: `TETO_PROMAX_USD` (5, por edição: `custo.json` soma as rodadas; sem resultado do SDK conta o que sobrava), `TETO_PROMAX_MIN` (120), `TETO_PROMAX_TURNOS` (400). Entrega = formato do `publicar-pasta` (`entrega/import.json` + mp4 + capas, atualizado a cada vídeo) e `status.json` para a barra. O worker confere (1080x1920, 10–120 s, sync, amostras, folha), escreve os textos que faltarem e publica; parou no teto → publica só os que passaram e o pedido vai para "precisa de ajuda" (`PRO MAX parou (<teto>) com k de n vídeos`). A pasta do agente sobrevive ao "Tentar de novo" (continua de onde parou) e vai para `_planos/<job>-agente` quando fica pronto.
- **Fora do Mac:** nada do 08c usa caminho, app ou serviço do Mac; na nuvem, o contêiner do worker acrescenta o isolamento de sistema.

## Produtos, Curadoria e Estúdio (09)

- **Etapas:** uma regra só em `lib/produtos/etapas.ts`. Sessão: preparando/pronto → Curadoria; gravando/bruto → Gravação; edição andando ou sem vídeo da edição atual → Edição; vídeo pendente → Revisão; senão Finalizado. Produto: a etapa da sessão mais recente (fora teste e lixeira); sem sessão, "Sem curadoria" ou "Para gravar" (tem roteiro). O banco entrega o resumo por sessão em `resumo_sessoes(creator)` (INVOKER, RLS de quem pede): status, teste, lixeira, `andando`, total/pendentes/aprovados/postados da edição atual (último job com vídeo visível, como o Acervo) e ganchos feitos.
- **Aba Produtos** (`/app/produtos`): lista ou grade (`localStorage` `cs-produtos-vista`), busca e filtros por etapa (`lib/produtos/lista.ts`). **Página do produto** (`/app/produtos/[id]`, `lib/produtos/pagina.ts`): marcas, placar, faixa da etapa, curadoria (resumo, Abrir, Ideias da IA), brutos, edições ("Sessão N de <produto>"), Textos e editar nome/nicho (`/api/produtos/editar`).
- **Produto novo** (aba e agenda, `ProdutoNovo.tsx`): nome, nicho (Moda, Beleza, Fitness, Casa, Livros, Outro; tamanhos só em Moda e Fitness), parecido; sem parecido, descrição (`produtos.dados.descricao`) e até 3 fotos. O app reduz a foto (1600 px, JPEG) e manda uma por vez para `/api/produtos/fotos`, que guarda no R2 em `c/<creator>/produtos/<produto>/<foto>.jpg` e em `produtos.dados.fotos`; leitura por `/api/media/foto/<id>` com o RLS. A 1ª foto vira a foto do produto.
- **Curadoria da IA em segundo plano** (`/api/produtos/curadoria`, `lib/produtos/curadoriaIa.ts`, `maxDuration` 120): marca `produtos.dados.curadoria_ia = {estado: montando, desde}` com trava otimista (`updated_at`), responde 202 e gera com `after()`: descrição + fotos no prompt, `ANTHROPIC_MODEL_ROTEIRO`, grava em `roteiros` (origem `ia`) pelo cliente admin, marca `pronta` e manda push para as donas e quem pediu; falha → `falhou` + push. `montando` há mais de 5 min conta como falha. Nunca grava se o produto já tem roteiro; `/api/ia/roteiro` devolve 409 enquanto monta. `de: "eu"` grava o roteiro do banco do nicho.
- **Estúdio:** "Programar" virou "Produtos"; o Histórico virou a **Curadoria** (`CuradoriaEstudio.tsx`): contagem por etapa, filtros (Andando padrão), caixa com rolagem que mostra 20 por vez e a folha do próximo passo.

## Ajustes (11)

- Sessão nova normal já vem com 1 cenário e modo "mesmo" (`novaSessao`); ela muda no plano.
- Estúdio, Produtos e o resumo das sessões leem em páginas de 1000 (`lerTudo`, como o Acervo), porque o PostgREST corta acima disso.
- `test/css.test.ts` varre todos os CSS: `font:` abreviado com `inherit` é descartado pelo navegador. Os testes rodam sempre em UTC (`vitest.config.mts`).
- Produto: aviso de fotos que não subiram (`?fotos_falharam=N`) e "Adicionar foto"; a curadoria da IA lê cada foto separada (uma ilegível não tira as outras). Mentora vê "Ver" no lugar dos botões de ação.

