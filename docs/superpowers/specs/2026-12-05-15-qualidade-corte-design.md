# 15 — Qualidade do corte (PRO e PRO MAX)

Data: 05/12/2026 · Branch: `corte-15` · Aprovação: Victor (abordagem A)

## Por que

A Vanessa liberou a edição do Devocional, mas reclamou de cortes que ela teria de refazer à mão:
fala quebrada com pausas no meio; vazios quando vai ao telefone (e no gancho das cores da blusa morcego);
última palavra cortada ("TikTok" → "tik to"); a palavra "módulo" aparecendo no vídeo; e o começo de vários
ganchos sumindo (reação "aaaaww", sacola jogada para o alto ou apertada perto da câmera). Victor: "esses tópicos
se aplicam ao pro e ao pro max". Sucesso = ela posta os vídeos sem retrabalho de corte; um gancho com começo
sobrando é aceitável (ela apara), um gancho sem o efeito não é.

## Metas

1. **Um módulo de corte (`cortes`) usado pelo PRO e pelo PRO MAX.** Recebe uma fala (item + palavras + energia
   do áudio) e devolve os pedaços a renderizar. Substitui o `apertar` no PRO; a ferramenta `trecho` do agente
   PRO MAX passa a usá-lo.
2. **Regras de corte (decididas com o Victor; números são propostas a ajustar com os vídeos de 06/12):**
   - **Gancho — começo:** 2,0 s antes da 1ª palavra, mas nunca antes do fim da palavra-chave "gancho" (+0,05 s).
     Se ela emendou em 0,8 s, a folga é 0,8 s. Take do app (sem palavra-chave): 2,0 s antes da 1ª palavra ou o
     começo do take. O ajuste fino por energia não mexe mais no começo do gancho (hoje ele pula de propósito o
     "som curto" inicial — é isso que come o "aaaaww" e a sacola).
   - **Gancho — vazios no meio** (cores: "amarelo" → vai ao telefone → troca → volta → pulinho → "vermelho"):
     vazio entre palavras > 0,6 s é cortado; a parte que volta leva 1,0 s antes da sua 1ª palavra (o pulinho);
     a parte que sai leva a folga normal de fim. Victor confirmou: o efeito visual do gancho vem sempre *antes*
     da fala (pulinho, reação, sacola), nunca parado depois dela — não há folga extra depois da palavra.
   - **Módulo e final:** começo na 1ª sílaba como hoje (≈ 0,02–0,04 s antes da voz); vazio > 0,6 s no meio é
     cortado deixando ≈ 0,15 s de respiro, emendando no silêncio (nunca no meio de som).
   - **Fim (todos):** depois do fim da voz da última palavra, com folga (≈ 0,08 s), nunca antes. Hoje o
     `apertar` sai 0,02 s *antes* e exige energia forte no fim — candidato do "tik to".
   - **Conferência por retranscrição (todos):** cada pedaço final é transcrito de novo com o Whisper local.
     Se a última palavra esperada não aparece inteira, o fim é alargado em passos curtos (até um limite); se
     "gancho"/"módulo"/"final" (e variantes do `VARIANTES`) aparece no começo ou no fim, o pedaço é aparado.
     Sem custo de API.
3. **PRO MAX:** `trecho` recebe a fala (fonte, s, e, tipo) e corta com o módulo; as `REGRAS_AGENTE.md` mudam:
   saem "gancho visual com pausa longa é um item só: não corte na pausa" e "entra NA 1ª sílaba" para gancho;
   entra que o corte fino é da ferramenta (o agente escolhe a fala, não a sílaba). Menos rodadas de `energia`.
4. **Revisor indisponível:** achar a causa real no Devocional (hipótese: resposta cortada por `max_tokens`,
   como a etapa "Grupos" do job aa77aefc), corrigir, e registrar o motivo no aviso/log (hoje some).

## Fora do escopo

- Único e avulso (tipo C), legendas, música, cor, curtos.
- Analisar imagem para achar efeitos do gancho (a folga de 2 s resolve; falso positivo ela apara).
- Mudar a escolha de takes, o plano de vídeos ou a conferência de sync.

## Anti-metas

- Cortar o efeito do gancho para "economizar" segundos.
- Emendas no meio de som (estalo, sílaba comida).
- Deixar o PRO e o PRO MAX com regras de corte diferentes.
- Aumentar o custo de API do PRO ou do PRO MAX.

## Restrições

- Worker Python (uv, ruff 120, `pytest -m "not referencia"`), roda no Mac (ffmpeg 9.1) — testes de render valem
  também com `STAFFY_FFMPEG_EXTRA`.
- Testes com áudio sintético (conftest) para as regras; o bruto do Devocional (gitignored, `dados/diag/`) só em
  teste `referencia`. Vídeo da Vanessa nunca vai para o git.
- Segredos só no ambiente; nada da conta TikTok dela. Orçamento até R$ 500/mês.
- Planos já salvos (`estado.json`) de jobs antigos continuam lendo (campo novo opcional).

## Abordagens consideradas

- **A) Módulo de corte único para os dois (escolhida).** Mesmas regras com teste automático; PRO MAX mais
  barato. Custo: mexe na ferramenta do agente e no render (uma fala vira vários pedaços).
- B) PRO no código, PRO MAX só por instrução ao agente. Menos código, mas o agente erraria os mesmos detalhes,
  gastaria mais rodadas e as edições divergiriam.
- C) Conferência só no vídeo pronto. Não consegue acrescentar a folga do gancho nem tirar pausas do meio.

## O que já está decidido sobre o como

- Uma fala com pausas cortadas continua **um trecho** (um arquivo em `trechos/`), feito dos pedaços emendados;
  `montar` e a sincronia por trecho não mudam.
- O `Item` ganha os pedaços (ex.: `partes: tuple[tuple[float, float], ...] | None`); `None` = um corte só
  (compatível com planos antigos).
- `decisoes.trecho_com_pausa` (Claude escolhe inteiro/antes/depois em pausa > 2,5 s) continua: ele decide
  *qual* fala fica; o módulo de corte tira os vazios do que ficou.
- Fala sem palavras reconhecidas ou pedaço curto demais: mantém o corte de hoje e registra aviso (não derruba).

## Decisões minhas (após a checagem do construtor; Victor confere)

- **Jobs antigos não são recortados.** As regras valem para edições novas; plano salvo com `partes=None` segue
  como está. O Devocional serve de teste `referencia`, não é re-renderizado para ela.
- **Pronto =** testes sintéticos de cada regra + um teste `referencia` no bruto do Devocional que confere casos
  conhecidos: item 3 sem o vazio de 1,8 s; "Módulo." solto (476–512 s) fora; nenhum trecho começa/termina com
  palavra-chave; última palavra inteira na retranscrição. Os números ficam em constantes nomeadas; o ajuste com
  os vídeos de 06/12 é uma rodada à parte, o plano não espera por eles.
- **PRO MAX — (s, e) do agente:** é a fala que ele escolheu. O módulo pode recuar o começo do gancho até o fim da
  palavra-chave "gancho" (que fica antes de `s`) e alargar o fim no máximo 0,3 s além de `e`. Um parâmetro
  `exato=1` deixa o agente forçar o corte dele quando o módulo errar (registrado no log).
- **Retranscrição:** usa o mesmo modelo Whisper já carregado no job e só as bordas de cada pedaço (≈ 1,5 s
  finais e ≈ 1 s iniciais), não o pedaço inteiro, para não somar minutos por vídeo.
- **Revisor:** o log do Devocional não tem o motivo. O plano começa medindo, sem chamar a API, o tamanho da
  resposta que 34 itens / N frases exigiriam contra `max(2000, 30 × frases)`; se a hipótese não fechar,
  entra só o registro do motivo e a correção espera a próxima falha.

## Deixado para o construtor

- Algoritmo exato de emenda no silêncio (janela de energia, limiar relativo como no `apertar`).
- Passos e limites do alargamento do fim e do aparo da palavra-chave.
- Como renderizar vários pedaços num trecho (trim/atrim + concat num ffmpeg, ou pedaços + concat).
- Formato da nova resposta da ferramenta `trecho` (incluir os pedaços e a retranscrição ajuda o agente).
