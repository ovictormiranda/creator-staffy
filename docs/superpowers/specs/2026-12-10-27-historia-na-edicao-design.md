# 27 — História na edição (coerência dos vídeos montados)

## Por quê
A edição monta cada vídeo quase por sorteio: um gancho, os módulos menos usados (desempate por palavra em comum)
e um CTA. Vanessa e Victor veem vídeos em que o gancho promete uma coisa que o corpo não mostra, ou o corpo pula
de assunto. "Esse tem sido o calcanhar de aquiles" (Victor). Queremos storytelling: o gancho promete, o corpo
entrega numa ordem natural, o CTA fecha.

## Metas
- Cada vídeo tenta cumprir a promessa do seu gancho com os módulos gravados.
- Corpo em ordem natural de história: mostra → detalhe → prova → preço (tamanho continua no fim do corpo, como hoje).
- O que um item exige (ex.: gancho "teste do amassado" exige o módulo do teste) entra no mesmo vídeo quando existe.
- Vale no normal e no PRO (planejador do worker). No PRO MAX, as mesmas regras entram nas instruções do agente.

## Não metas / anti-metas
- **Nunca reduzir a quantidade de vídeos** (decisão do Victor: "quanto mais vídeos melhor"; vídeos sem história
  também podem performar). Vídeo que não fecha a história sai do mesmo jeito, com um aviso na revisão.
- Não depender da conferência: sem marcas, a edição precisa melhorar igual (as marcas são dica).
- Não mudar cortes, cenários, zoom, legendas, textos de post, nem o revisor de itens do PRO (08c).
- Não deixar a IA travar a edição: se ela falhar, vale o plano das regras.
- Não quebrar a semente: reprocessar o mesmo job com as mesmas marcas dá o mesmo plano.
- "No máximo 2 chamadas" são 2 pedidos lógicos; cada um pode repetir uma vez se a resposta vier inválida.

## Restrições
- Orçamento até R$ 500/mês: no máximo 2 chamadas de IA por edição, texto só (sem imagem), modelo do revisor
  (`modelo_revisor`, Sonnet) com saída compacta.
- Worker Python no Mac (`worker/src/staffy_worker`), testes pytest; a ia.py valida com pydantic e tenta de novo uma vez.
- Respeitar o que o planejador já garante: 2 vídeos por gancho (mínimo e máximo de módulos), `grp` (mesmo assunto
  nunca junto), `anexo` (cola no dono), regra de cenário por modo, gancho de tamanho não repete tamanho, equilíbrio
  de uso dos módulos, semente fixa.
- Segredos só no `_secrets/credentials.env`. Nada de migração de banco se der para evitar.

## Abordagens consideradas
1. **Regras no planejador + revisor de IA no fim (escolhida).** Uma chamada marca os itens, o planejador usa as
   marcas, uma segunda chamada revisa o plano e propõe trocas validadas pelo código. Previsível, barata, melhora
   mesmo sem conferência; se a IA falhar, fica o plano das regras.
2. **A IA monta todos os vídeos.** História mais caprichada, mas menos previsível (reprocessar muda), tende a
   repetir módulos, resposta grande e lenta (vimos o corte por tamanho na conferência 26).
3. **Só regras com as marcas da conferência.** De graça, mas só melhora quando ela conferiu o roteiro.
Victor escolheu a 1, no normal e no PRO; PRO MAX recebe as regras como texto.

## Como funciona

### Etapa nova "historia" (antes de "planejar"), cacheada como as outras etapas (`_etapa`)
Uma chamada de IA recebe:
- a lista de itens finais (depois do revisor no PRO): `i`, tipo G/M/F, texto falado, duração;
- as dicas do roteiro: textos atuais de ganchos, módulos escolhidos e CTAs da sessão, com `papel`/`exige` quando
  a conferência gravou (lidos do `config` da sessão, onde a 26 guarda as marcas);
- o produto (nome, nicho).
Devolve, por item: `papel` (abre | mostra | detalhe | prova | preco | fecha), `assunto` (até 4 palavras),
e para ganchos `promete` (até 6 palavras) e `pede` (lista de `i` de módulos que cumprem a promessa, pode ser vazia).
Validação no código: `i` inexistente é ignorado; papel fora da lista vira null; `pede` só aceita módulos (tipo M).
Itens sem marca (IA falhou ou omitiu) seguem sem papel.

### Planejador (`planejar.py`) com as marcas (parâmetro opcional; sem marcas = comportamento de hoje)
Para cada vídeo:
1. Primeiro, os módulos de `pede` do gancho que ainda cabem (respeitando grp, cenário e o tamanho do corpo),
   o menos usado primeiro.
2. Completa como hoje (menos usado, regra do cenário, desempate pela semente), preferindo não repetir `assunto`.
3. Ordena o corpo pelo papel: mostra → detalhe → prova → preco → (sem papel, na ordem em que entrou); o módulo de
   tamanho e o CTA continuam no fim; `anexo` continua colado no dono. A ordem não pode furar a regra de cenário do
   modo "troca"/"mesmo"; no "aleatorio" (cenário trocando a cada corte), se a ordem por papel quebrar a troca, a
   troca de cenário vence (é a regra visual que ela já aprovou).
4. Zoom recalculado depois da ordem (como hoje, a partir da sequência final).
Cada vídeo leva `historia_ok: bool` e `falta: str | None` (o que o gancho prometeu e nenhum módulo do vídeo entrega).

### Revisor do plano (segunda chamada, depois de planejar)
Recebe os vídeos (gancho, corpo, CTA com textos e papéis) e devolve no máximo uma troca por vídeo:
`{n, sai: i, entra: i, porque}`. O código só aplica se: `entra` existe, é do mesmo tipo de `sai`, não está no vídeo,
não fere grp/anexo/cenário, e o uso do módulo que entra não passa do uso máximo atual + 1 (não concentra tudo num
módulo só). Troca aplicada reordena e recalcula zoom/cantos/duração do vídeo. Trocas inválidas são ignoradas com
aviso no log do job. Pode também marcar `historia_ok=false` com uma frase curta (vira o aviso).
Determinismo: as duas respostas ficam cacheadas na pasta da rodada (etapa), então retomar um job interrompido não
muda o plano. "Tentar de novo" abre uma rodada nova e pode pedir marcas novas (como já acontece com o revisor PRO).
Job retomado depois do deploy que já tinha "planejar" feito sem "historia" segue sem as etapas novas.

### Aviso na revisão
Vídeo com `historia_ok=false` sobe normalmente com uma frase curta (ex.: "o gancho promete o teste do amassado e
nenhum módulo mostra"). O aviso aparece no cartão do vídeo na revisão do app, discreto, só para dona/mentora/operador.
Onde guardar: [decisão do builder, ver abaixo].

### PRO MAX
`REGRAS_AGENTE.md` ganha uma seção "História do vídeo" com as mesmas regras (cumprir a promessa do gancho, ordem
mostra → detalhe → prova → preço, não repetir assunto, nunca deixar de entregar vídeo por isso) e o `sessao.json`
dele passa a levar as marcas do roteiro quando existirem.

### Falhas
- IA da etapa "historia" falhou: planeja sem marcas (igual hoje), aviso no log, job segue.
- Revisor do plano falhou: fica o plano das regras.
- Custo das duas chamadas entra no `custo_usd` do job (já existe).

## O que fica para o builder
- Onde guardar o aviso por vídeo: preferência por não exigir migração (ex.: chave nova dentro de `textos` ou do
  `resumo` do job) e o app mostrar no cartão da revisão. Se exigir migração, backup antes.
- Formato exato dos prompts (curto, JSON compacto, `max_tokens` com folga: a conferência mostrou que 26 itens
  cortavam em 4000 tokens).
- Como casar marcas da conferência (por texto do roteiro) com os itens falados: a IA faz o casamento dentro da
  mesma chamada; o código não tenta casar texto.
- Limite de itens mandados à IA (sessões grandes): mandar todos; se passar de ~80 itens, dividir não é necessário
  agora — registrar como risco.

## Decisões do builder (calls do Claude, para o Victor conferir)
- O revisor do plano só troca módulos do corpo (M que não é tamanho); gancho, tamanho e CTA não mudam.
- `pede` não inclui o módulo de tamanho (ele já entra sempre no fim do corpo).
- `historia_ok` = verdadeiro quando o gancho não promete nada específico (`promete` vazio) ou quando algum módulo
  de `pede` está no vídeo; recalculado pelo código depois de cada troca. O revisor pode só derrubar para falso
  com uma frase (nunca levantar sem um módulo de `pede`).
