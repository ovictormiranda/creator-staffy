# Creator Staffy — plano 07b2: preparação da gravação, roteiro e ✨ IA

Data: 02/12/2026 · Autor: Victor (com o Claude, sessão de brainstorming) · Status: rascunho para aprovação

## 1. Intenção

No protótipo, preparar uma gravação é uma página longa com cinco blocos de decisão (cenários, tamanho e quantidade, ganchos, corpo, CTAs, formatos) antes de poder gravar. O Victor quer a UX "mais fluida e intuitiva" em todo o app. O 07b2 transforma a preparação num **plano pronto que ela só ajusta**: abre com o plano sugerido e um botão de gravar; ganchos, corpo e CTAs ficam em blocos fechados que ela abre quando quer; os ganchos podem ser revisados um por vez, como cartões. As ✨ IA passam a rodar pelo servidor do app.

Referência visual aprovada: artifact "Preparação: esboços" (https://claude.ai/artifact/Y74oFLLV4Cjmkd9eSN81nX). Escolha: **direção A (plano pronto), com o modo "um por vez" da direção B dentro do bloco Ganchos**.

Próximos: 07c (teleprompter, envio do bruto, vídeo avulso), 07d, 07e, 07f, 07g.

## 2. Metas, não metas e antimetas

**Metas**
- **Entrar na preparação** a partir da gravação marcada na agenda ("Preparar" na ficha do compromisso de gravação e no "Seu dia"), de "Programar gravação" do card do produto, ou retomando uma sessão em preparo. A sessão nova fica ligada ao compromisso (`compromissos.sessao_id`).
- **Tela da preparação** (`/app/sessao/<id>`): produto (foto, nome, ★ curadoria), cronômetro de preparação, **painel do plano** ("30 vídeos em uns 13 min de gravação", cenários, montagem, tamanho, ganchos) com **Começar a gravar** e **Mudar o plano**; blocos **Ganchos**, **Corpo**, **CTAs**, **Formatos extras**, cada um com estado (✓ pronto, "10 de 12", sugestões) e aberto sob demanda; "Contexto do produto e vídeos de referência" recolhido.
- **Mudar o plano**: cenários (1–5), montagem (aleatório, 1 troca, mesmo cenário, misturar), tamanho do vídeo (1–2, 2–3, 3–4 módulos) e quantidade de vídeos, com o resultado na hora (ganchos a gravar, módulos por cenário, takes e minutos). A quantidade ajusta a lista de ganchos, como no protótipo.
- **Itens do roteiro** (gancho, módulo, CTA): voltar versão, trocar (próxima versão ou próxima opção do banco), editar (gancho: fala, headline, ação), ✨ IA; tags (tipo, referência/padrão, editado, IA); link "ver vídeo" da referência. Módulos: escolher/remover (tamanhos sempre entra; mínimo pelo tamanho do vídeo, máximo 15), escrever um módulo, ✨ adicionar módulo com IA.
- **Ganchos um por vez**: dentro do bloco Ganchos, alternar entre lista e modo cartão (um gancho grande, Trocar/Editar/✨ IA, passar para o lado, "pular o resto").
- **Formatos extras**: usar como gancho extra; "Programar vídeo único" cria uma sessão do tipo único com roteiro por cenas (editável).
- **Criar do zero**: produto novo sem roteiro → a IA monta ganchos, módulos e CTAs (ou copia de um produto parecido escolhido), com tela de espera; sem IA, monta do banco do nicho.
- **Finalizar a preparação** (validações do protótipo: cenários escolhidos, mínimo e máximo de módulos) → tela "Preparação concluída em mm:ss" com **Iniciar gravação** (leva ao 07c; até lá, "em breve") e "Voltar e ajustar".
- **DNA**: cada edição, troca, voto da IA e mudança de plano vira um `evento`, como no protótipo.
- **✨ IA** pelo servidor (`/api/ia`), com limite por pessoa.

**Não metas**
- Gravação, teleprompter e envio (07c). Revisão dos vídeos (07d).
- Renomear produto e trocar a foto pelo roteiro (já existe "Trocar foto" no card).
- Edição colaborativa em tempo real entre aparelhos (só proteção contra sobrescrever).

**Antimetas**
- Perder edição dela (aparelho que salva por cima do outro, fechar a aba no meio).
- Precisar decidir tudo antes de poder gravar.
- Chave da IA no navegador, pedido livre de texto para a IA, ou custo sem teto.
- Sessões importadas do protótipo abrindo quebradas.

## 3. Restrições

- Base: Next.js 16 (Vercel gru1), Supabase com RLS (escrever: dona e operador; mentora só lê), design system e `DESIGN.md`, Taste Skill na conferência visual (390/834/1280, claro e escuro), como no 07b1.
- Formato de dados igual ao do protótipo (abaixo): o worker do plano 08 e a reimportação da virada dependem dele.
- Orçamento: até R$ 500/mês; IA com teto de gasto definido no Console da Anthropic pelo Victor.
- Testes em staging; prod com aprovação.

## 4. Abordagens (escolhidas pelo Victor em 02/12)

1. **Dados da sessão**: manter o formato do protótipo em `sessoes.roteiro` (ganchos, módulos, CTAs, mod_sel, feitos, beats) e `sessoes.config` (cen, modo, corpo, nvid, gextra, pedido…), com versões `{hist, i}` por item. *Rejeitado:* uma tabela por item (conversão das sessões importadas, mudança no que o worker lê).
2. **Salvar**: salvamento automático da sessão inteira ~1 s depois de cada mudança, com conferência de versão (`updated_at`): se outro aparelho salvou antes, a tela recarrega com a versão mais nova e avisa "Atualizei com o que você fez no outro aparelho"; eventos do DNA gravados junto. *Rejeitado:* uma rota por ação.
3. **IA**: `/api/ia` com pedidos fixos (`gancho`, `modulo`, `cta`, `roteiro`), prompt montado no servidor com contexto do produto, exemplos reais do nicho (`referencias`) e as últimas edições dela; limite por pessoa (30 pedidos por hora); modelo rápido para itens (padrão `claude-haiku-4-5`, `ANTHROPIC_MODEL`) e mais forte para `roteiro` (`ANTHROPIC_MODEL_ROTEIRO`), configuráveis no Vercel. *Rejeitado:* o navegador mandar o texto do pedido.

## 5. Como funciona (decidido)

- **Regras do plano portadas do protótipo** (`app.js`), em funções puras com testes: `NG=15`, `NM=8`, `NM_MAX=15`, `NC=4`; `CORPO` = `12` (1–2 módulos, ~20–30 s, até 60 vídeos, mín. 4 módulos), `23` (2–3, ~28–38 s, até 44, mín. 5), `34` (3–4, ~35–50 s, até 34, mín. 6); `corpoDe`, `nvidDe`, `ngDe` (cada gancho rende 2 vídeos), `ajustaG`, `plano` (divisão por cenário), `nTakes` (~20 s por take para estimar minutos), `planoAntigo` (sessões sem `cen`), `finalizarPrep` (validações), `novaSessao`, `novaSessaoUnica`, `novaAvulsa` (a avulsa é do 07c), `trocar`/`anterior`/`salvarEdicao`/`toggleMod`/`mNovo`, `pool` (banco de ganchos e CTAs do roteiro do produto).
- **Roteiro do produto**: tabela `roteiros` (`conteudo` com ganchos, ganchos_alt, ctas, ctas_alt, modulos, contexto, formatos, refs, curadoria). Produto sem roteiro → "Criar do zero" grava um roteiro novo nessa tabela (origem `ia`, `similar` ou `banco`). Referências do nicho em `referencias` (exemplos, módulos-base, formatos, CTAs extras).
- **Plano sugerido ao abrir**: o da sessão; numa sessão nova, os padrões do protótipo (`corpo` 12, `nvid` 30), cenários sem escolha até ela tocar (o botão de gravar só libera com cenários escolhidos, como o "Finalizar" do protótipo).
- **Cronômetro**: preparação conta do início ao "Finalizar", com pausas (`tempos` como no protótipo).

## 6. Respostas às perguntas do revisor (02/12)

- **"Começar a gravar" = finalizar**: um toque só. Roda as validações (se faltar algo, abre o bloco certo com a mensagem), para o cronômetro, marca a sessão como preparada e leva à gravação (07c). Até o 07c existir, mostra "Preparação concluída em mm:ss" com "Voltar e ajustar". Não existe um segundo botão "Iniciar gravação" no 07b2.
- **"Programar gravação" no card do produto**: abre a ficha de gravação da agenda já com o produto; ao salvar, cria o compromisso e a sessão ligados (`compromissos.sessao_id`). "Preparar" (na ficha, no "Seu dia" e no card) retoma a sessão em preparo daquele compromisso, se já houver; um compromisso tem no máximo uma sessão. Um produto pode ter mais de uma sessão (datas diferentes).
- **Vídeo único**: o 07b2 só cria a sessão do tipo único com as cenas do formato (e mostra que foi programada). Ajustar as cenas e gravar ficam no 07c.
- **Conflito ao salvar** (decidido pelo construtor do desenho): as mudanças pendentes ficam na memória da tela; se a conferência de versão falhar, a tela busca a versão nova e reaplica por cima dela as mudanças dela que ainda não foram salvas (por item; no mesmo item, vale a dela, a mais recente), e salva de novo. Os eventos do DNA só são gravados quando o salvamento passa. Ao esconder ou fechar a aba, salva na hora (`fetch` com `keepalive`). Sem cópia local no aparelho.
- **Edições do operador**: cada evento guarda quem fez (`autor`). O "jeito dela" que entra no pedido da IA usa só as edições da própria creator. O limite de 30 pedidos por hora é por pessoa.
- **Criar do zero sem IA**: se a IA falhar, demorar mais de ~45 s, bater o limite ou estiver sem chave, a tela de espera troca para "Não consegui criar com a IA agora" com "Montar com o banco do nicho" e "Tentar de novo" (não monta sozinha). O pedido `roteiro` conta 1 no limite.

## 7. O que fica para o construtor

Componentes e rotas exatos (reaproveitar `ScriptItemCard`, `ScriptItemList`, `VersionedField`, `StepBadge`, `Modal`), forma do salvamento (rota ou server action), prompts exatos da IA (a partir dos do protótipo, com JSON validado), textos de espera, layout fino dentro do design system.
