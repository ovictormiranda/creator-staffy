# Creator Staffy — plano 08b: vídeo único, avulso e as ferramentas do Victor para "precisa de ajuda"

## Por quê

O 08a liga o worker do Mac só para a sessão normal; vídeo único e avulso são recusados ("entram no plano 08b"). A bateria de testes com a Vanessa (próxima etapa depois do 08b) vai passar pelos três jeitos de pedir vídeo, então os três precisam sair editados sem ninguém mexer. E o reteste da Clea (03/12) mostrou que, quando a edição pede ajuda, o Victor não tem o que fazer além de "Marcar como editado": 5 dos 6 vídeos barrados eram falsos e não havia como mandá-los para ela.

Ordem combinada: 08a (reteste → prod) → 07h Acervo → **08b** → bateria de testes no iPhone.

## O que é sucesso

- Vídeo único mandado para edição volta como **1 vídeo** na revisão dela, com headline, legenda e 5 hashtags.
- Vídeo avulso volta editado **seguindo o pedido dela à risca** (o que ela marcou e as observações), com 1–2 cortes curtos sem fala quando ela pediu.
- Quando uma edição pede ajuda, o Victor resolve **pelo app**, do iPhone: assiste os barrados e libera os bons, tenta de novo, ou descarta um vídeo ruim antes de ela ver.

## Não é objetivo

- Coerência da história na montagem (registrada para depois da bateria).
- Reprocessar "a partir de uma etapa" escolhida (o "Tentar de novo" refaz do zero; o "Editar de novo" do 07h cria outra edição).
- Subir à mão um vídeo editado fora do app (descartado pelo Victor em 03/12).
- Vídeo deitado (horizontal): não é convertido; vai para ajuda.

## Anti-objetivos

- Ela ver um vídeo barrado (na revisão, no Acervo, nos contadores ou por link) antes de o Victor liberar.
- Reordenar o que ela disse num avulso, ou ignorar as observações dela.
- "Tentar de novo" duplicar vídeos de uma edição que já publicou alguns.
- Um vídeo descartado sumir sem volta (vai para a lixeira, como os brutos).

## Abordagens

- **Escolhida (Victor, 03/12):** o mesmo worker do 08a, com um ramo por tipo de sessão (normal, único, avulso) que reaproveita as etapas (baixar, transcrever, cortar no padrão dela, montar, conferir, textos, publicar). Barrado vira **um vídeo como os outros, com o estado `barrado`** (abordagem A), escondido dela pelo banco e pelas consultas; "Liberar" só troca o estado.
- Descartada (B): barrados numa lista separada — "Liberar" teria de copiar o vídeo e são duas estruturas com o mesmo conteúdo.
- Descartada: um worker separado para único/avulso — duplicaria transcrição, cortes, conferências e textos.

## Como funciona

### Vídeo único
- Entrada: a sessão `unico` tem `beats` = cenas na ordem (`{cena, o_que, seg}`), criadas do formato e editáveis por ela.
- Regra do protótipo (PROCESSAMENTO.md, 25/11): seguir a ordem das cenas; de cada cena fica a **última tentativa**, ou a que ela marcar falando "ESSA É A BOA". Cortar pausas e erros no padrão de corte dela; HEVC; −14 LUFS; **1 post** (headline, legenda, 5 hashtags) — os mesmos parâmetros de saída e conferências do 08a.
- Gravado pelo app (07c2): cada take já vem marcado com a cena (`meta.take.parte = "cena"`, `k`); vale a tentativa marcada como boa, senão a última.
- Bruto longo (gravado como hoje): a transcrição e o Claude (com as falas/descrições das cenas e a folha de contato quando a cena não tem fala) apontam onde começa cada tentativa de cada cena; fica a última/"ESSA É A BOA".
- Dúvida ou cena não achada → **precisa de ajuda** com o motivo dizendo qual cena ("não achei a cena 3: 'mostrar o caimento'"). Decisão minha: o vídeo sai montado com as cenas achadas e fica **barrado** com esse motivo, para o Victor assistir e decidir — liberar assim mesmo, ou pedir que ela regrave a cena. "Tentar de novo" não resolve esse caso (a escolha usa a mesma semente), e isso está certo.

### Avulso
- Entrada: `config.pedido.o_que = {cortes, audio, textos, curto}` e `config.pedido.obs`, e o produto (ou "sem produto" com nome livre).
- `cortes` marcado: cortar pausas, erros e repetições no padrão dela (entra na 1ª sílaba, sai no fim da última palavra), **sem reordenar** o que ela disse. Desmarcado: o vídeo inteiro, só no formato de saída.
- `audio` marcado: −14 LUFS (loudnorm 2 passos, como no 08a). Desmarcado: mantém o nível original.
- `textos` marcado: headline, legenda e 5 hashtags no tom dela. Desmarcado: sai sem textos.
- `obs`: vai para o Claude como regra nas decisões de corte e nos textos, e é lida antes de editar. Se pedir algo que o worker não faz (ex.: trocar música), o vídeo sai e a observação fica anotada no log da edição ("observação não atendida: …"), visível em Detalhes técnicos (decisão minha: sem push, para não virar ruído).
- `curto` marcado: **1–2 cortes curtos sem fala**, porte do `curtos.py` (protótipo, 25/11): trechos sem fala escolhidos pela imagem (movimento, nitidez, enquadramento), conferidos pela folha de contato. Se não achar nenhum bom, publica só o principal e anota no log da edição ("não achei curto bom"), visível em Detalhes técnicos.
- Vários arquivos no avulso: emendados na ordem em que ela enviou (`brutos.ordem`).
- Saída: o vídeo principal (+ curtos). Conferências (decisão minha): sincronia, desvio do áudio e folha de contato sempre; a de 1ª/última palavra só quando `cortes` está marcado (sem cortes, o começo e o fim são os dela).

### Barrados (abordagem A)
- Vídeo que não passa numa conferência **sobe assim mesmo** para o R2 (final e capa) e é publicado com `status = 'barrado'` e o motivo da conferência. Os textos também são gerados, para estar pronto se for liberado.
- A regra dos 80% não muda (barrado conta como não passou); `n_videos` do aviso conta só os não barrados.
- Banco: `videos.status` aceita `barrado`; política de leitura esconde `barrado` de quem não é operador; a creator não consegue mudar o status para nem de `barrado` (só a função de liberar). Consultas da creator (revisão, Acervo, contadores do Estúdio, Painel, liberáveis do espaço) ignoram `barrado`.
- Link do arquivo (`/api/media/...`) de um barrado: só para o operador.

### Estado da edição enquanto pede ajuda (como no 08a)
- Em `precisa_ajuda`, os vídeos que passaram já estão na revisão dela (sem push para ela); o Victor recebe "Sessão precisa de ajuda".
- Liberar ou descartar não muda o estado da edição; quando ele terminar, usa "Marcar como editado" (já existe) e a edição vira `pronto`. Se descartar tudo, a edição fica sem vídeo para ela e "Tentar de novo" volta a aparecer.

### Ferramentas do operador (no app)
Em **Acervo › Brutos › Detalhes técnicos** e no mesmo bloco na sessão (07h), só para o operador:
- **Barrados**: cada um com capa, player, n.º e o motivo; **Liberar** → vira `pendente` (entra na revisão dela, evento `liberar`) e ela recebe o aviso "Seus vídeos estão prontos" (um aviso por edição a cada minuto, juntando os liberados). Se a sessão já estava `validado`, volta a ter vídeo para revisar (mesmo tratamento do "Editar de novo": o cronômetro soma).
- **Tentar de novo** (edição em `erro`, ou `precisa_ajuda` **sem nenhum vídeo para ela** — barrados não contam): manda os barrados daquela edição para a lixeira, recoloca o mesmo pedido na fila e o worker **recomeça do zero** (apaga a pasta de trabalho daquele pedido). Com vídeo já na revisão dela o botão não aparece — o caminho é "Editar de novo" (nova edição). Sessões único/avulso que o 08a recusou estão em `erro`: é por aqui que voltam para a fila (sem migração).
- **Descartar** (qualquer vídeo da edição, inclusive pendente): manda para a lixeira (`na_lixeira_em`), some da revisão e do Acervo dela; evento `descartar` com motivo opcional. A lixeira segue a regra existente (sai do R2 em 30 dias).
- Todas as ações: só operador (funções `SECURITY DEFINER` checando o papel; a rota responde 403 para dona e mentora).

## Restrições

- Mesmas do 08a (worker): Python 3.12/uv no Mac pelo launchd; segredos só no `credentials.env`; bruto nunca apagado nem alterado; saída 1080x1920 HEVC, −14 LUFS; Claude só pela API com JSON validado; escolhas com semente = sessão.
- Mesmas do app: Next.js 16, RLS, rotas `POST /api/<área>/<ação>` com Zod, textos em português do Brasil, toque ≥ 44 px, iPhone primeiro.
- `creatoros/` é só leitura (o `curtos.py` e o PROCESSAMENTO.md são referência).
- Budget de IA: uma sessão normal custou ~US$ 0,56 no reteste; único/avulso devem ficar abaixo disso.

## O que fica para quem constrói

- Como alinhar tentativas às cenas no bruto longo (prompt, uso da folha de contato), dentro da regra "dúvida → ajuda".
- Pesos e limites da escolha de curtos pela imagem (partir do `curtos.py`), duração de cada curto.
- Layout do player e da lista de barrados para o operador.
- Como juntar os avisos de liberados por minuto.
