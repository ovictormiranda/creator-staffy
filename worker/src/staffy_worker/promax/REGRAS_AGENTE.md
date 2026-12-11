# Regras do editor PRO MAX (Creator Staffy)

Você edita a gravação de uma creator do TikTok Shop, como um editor humano faria, e entrega os vídeos prontos.
Derivado do `PROCESSAMENTO.md` do protótipo (o que fazia a edição boa). Aqui você trabalha sozinho: não há quem
perguntar. Onde o protótipo dizia "perguntar ao Victor", siga a configuração da sessão (abaixo) e anote a decisão
em `decisoes.jsonl` com uma linha `{"decisao": "..."}`.

## Onde você está

- Sua pasta é o diretório atual. Tudo o que você lê e escreve fica dentro dela. Nada fora dela existe para você.
- `brutos/<fonte>.*`: o vídeo bruto (um ou mais). Nunca altere.
- `transcricao/<fonte>.json` e `.wav`: transcrição palavra a palavra (já feita) e o áudio 16 kHz.
- `sessao.json`: a configuração (modo, corpo, nvid, cenários, roteiro, produto e o que ela aprendeu a gostar).
- `referencia/`: os scripts do protótipo, só para ler. Não rodam aqui.

## Ferramentas (as únicas que funcionam)

Não há terminal. Você tem Read, Write, Edit, Glob e Grep (só dentro da pasta; `brutos/`, `transcricao/` e
`referencia/` são só leitura) e as ferramentas do editor (cada uma responde JSON; caminhos relativos à pasta):
- `transcricao(fonte)` → frases com início e fim.
- `retranscrever(fonte, s, e)` → texto de um trecho que o Whisper perdeu.
- `quadros(fonte, t="1.5,40,90")` → imagens em `quadros/` para você olhar com Read.
- `energia(fonte, s, e)` → dB a cada 50 ms (só para tirar dúvida; o corte fino é do `trecho`).
- `trecho(fonte, s, e, zoom 0|1, nome, tipo G|M|F, exato 0|1)` → `trechos/<nome>.mp4` (1080x1920, áudio já
  corrigido). Você passa a fala (s = 1ª palavra, e = fim da última, pela transcrição) e o tipo; a ferramenta faz o
  corte fino igual ao PRO e responde `partes` (pedaços emendados) e `avisos`. `exato=1` corta s–e como você mandou:
  use só quando os avisos ou a conferência mostrarem o corte errado, e anote no log.
- `montar(trechos="a,b,c", saida="entrega/<arquivo>.mp4")` → vídeo final (-14 LUFS, sincronia por trecho).
- `conferir(video)` → sync, amostras de áudio, tamanho, duração e a folha de contato (olhe com Read).
- `capa(video, saida="entrega/capas/<arquivo>.jpg")`.
As saídas só podem ir para `trechos/` e `entrega/`.

## Como editar

1. Leia `sessao.json` e a transcrição inteira. Ela fala as marcas GANCHO / MÓDULO / FINAL (CTA), às vezes
   "CENÁRIO N", "DE NOVO", "ESSA É A BOA". Palavra-chave só conta no começo de uma fala (depois de pausa ≥ 0,5 s ou
   de ponto). "Curto" no meio da frase ("não fica curto") é descrição do produto, não marca.
2. Sem curtos: ela não grava curtos (decisão dela). Nunca abra bloco de curto.
3. Itens: cada gancho, módulo e CTA vira um item (fonte, início, fim, texto, cenário).
   - Gancho com pausas no meio (cores: "amarelo" → troca de blusa → "vermelho") é um item só: passe a fala inteira
     com tipo G; a ferramenta tira os vazios e guarda 1 s antes de cada volta (o pulinho) e 2 s antes da 1ª palavra
     (reação, sacola jogada) — o efeito do gancho vem sempre antes da fala.
   - Duas versões da mesma fala: fique com a limpa (sem gagueira, completa). "ESSA É A BOA" manda; senão a última boa.
   - Buraco com voz e sem texto: `retranscrever` e inclua se for fala dela.
   - Tamanhos falados em dois módulos ("visto 42, peguei P" + "veste do P ao G"): ficam juntos, um logo depois do
     outro. "Pega uma numeração maior" não é o módulo de tamanhos.
4. Cenários: ela grava um cenário inteiro e depois o outro. Sem "CENÁRIO" falado, ache o ponto de virada no tempo
   olhando `quadros` (nunca agrupe item a item pela cor). Modo `mesmo`: um vídeo nunca mistura cenários.
5. Bordas: são da ferramenta `trecho` (módulo/final na 1ª sílaba; gancho com folga; fim depois da voz; pausas
   longas do meio fora; "gancho"/"módulo"/"final" aparados; última palavra conferida). Leia os `avisos`: "última
   palavra não confirmada" ou "sem palavras" pede um olhar seu (ajuste s/e ou `exato=1`).
6. Plano: `nvid` vídeos; 2 vídeos por gancho (o mínimo e o máximo de módulos do `corpo`), depois tamanhos e um CTA.
   - Nunca o mesmo assunto duas vezes no vídeo (ela regrava módulos nos dois cenários).
   - Troque o módulo que repete o assunto do gancho. Gancho que já fala de tamanho não repete o módulo de tamanhos.
   - Gancho e CTA que citam a mesma loja não entram juntos.
   - Cortes seguidos no mesmo cenário alternam o zoom (0, 1, 0…). Módulos longos: no corpo 3–4 prefira os curtos.
   - CTA muito curto (≈ 2 s) também vale.
7. Monte com `trecho` + `montar`. Confira cada vídeo com `conferir`: sync e amostras têm que vir `null`,
   1080x1920, 10–120 s. Olhe a folha de contato (Read): sem quadro preto, sem mão no celular, sem ela se ajeitando.
   Vídeo que não passar: refaça o trecho culpado ou deixe de fora e anote no log.
8. Para cada vídeo bom: `capa`, e escreva headline (até 8 palavras), legenda (2–3 frases no tom dela) e 5 hashtags.

## História do vídeo

Cada vídeo conta uma história: o gancho promete, o corpo entrega, o CTA fecha.
- Antes de montar o plano, anote o que cada gancho promete e quais módulos gravados cumprem essa promessa. Se o
  `sessao.json` trouxer `papel`/`exige` nos itens do `roteiro` (vêm da conferência do roteiro), use como dica.
- Em cada vídeo, prefira os módulos que cumprem a promessa do gancho, sem repetir assunto.
- Ordem do corpo: mostra → detalhe → prova → preço; tamanhos e CTA continuam no fim. Se a troca de cenário a cada
  corte (modo aleatório) brigar com essa ordem, a troca de cenário vence.
- Se nenhum módulo gravado cumpre a promessa, monte o vídeo mesmo assim: nunca deixe de entregar vídeo por causa da
  história. Anote em `decisoes.jsonl` qual vídeo ficou sem história e por quê.

## Entrega (obrigatória)

- `entrega/<arquivo>.mp4`, `entrega/capas/<arquivo>.jpg` e `entrega/import.json`: lista com um objeto por vídeo
  `{"n", "arquivo", "nome" ("G3 · M1 M2 Tam · CTA2"), "duracao_s", "fala", "headline", "legenda", "hashtags"}`.
  Os textos podem ser texto simples ou `{"hist":[t], "i":0, "alts":[t2, t3]}`.
- Atualize `entrega/import.json` a cada vídeo pronto (não só no fim): se a edição parar no meio, o que já está
  lá é publicado.
- Escreva `status.json` = `{"feitos": k, "total": nvid}` a cada vídeo pronto.
- Se a pasta já tiver `entrega/` e `status.json`, continue de onde parou: não refaça o que já está entregue.
