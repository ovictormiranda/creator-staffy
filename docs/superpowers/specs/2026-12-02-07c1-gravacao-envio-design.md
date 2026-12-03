# Creator Staffy — plano 07c1: gravar como hoje, subir o bruto, avulso e vídeo único

Data: 02/12/2026 · Autor: Victor (com o Claude, sessão de brainstorming) · Status: rascunho para aprovação

## 1. Intenção

Fechar o caminho da gravação até a edição sem AirDrop: depois da preparação (07b2), a Vanessa grava como já grava hoje (roteiro no iPad ou no computador, câmera frontal do iPhone), sobe o bruto direto do iPhone para a nuvem e manda para edição. O vídeo avulso e o vídeo único usam o mesmo caminho.

O 07c foi dividido em três partes, decididas em 02/12:
- **07c1 (este):** jeito 3 "vendo o roteiro em outra tela", envio do bruto, avulso, vídeo único, e a lista "Brutos para editar" do operador. Funciona em qualquer celular; é o que destrava a virada.
- **07c2:** jeito 1, câmera dentro do app (frontal, melhor qualidade que o aparelho oferecer, bloco do roteiro por cima com modo teleprompter ou texto parado, setas para cenário, parte e próximo take; cada take vira um arquivo marcado e sobe durante a gravação).
- **07c3:** jeito 2, app Câmera nativo com o roteiro numa janelinha flutuante por cima.
- Antes do 07c2/07c3: página de teste de compatibilidade (aparelho mostra o que consegue e grava uma amostra), para o Victor e as creators de teste abrirem no próprio celular. Alvo: iPhone (todas as creators de teste usam iPhone); Android quando o aparelho suportar.
- Princípio para todos: o app pede a melhor qualidade que cada aparelho oferece e só mostra um jeito de gravar se o aparelho suportar; o jeito 3 funciona em qualquer celular e é sempre a saída garantida.

Consequência registrada para o plano 08: o processamento vai receber dois formatos — takes já marcados (07c2) e arquivo longo com palavras-chave (07c1 e 07c3).

## 2. Metas, não metas e antimetas

**Metas**
- **Escolher como gravar:** ao "Começar a gravar" (fim da preparação), a tela "Como você vai gravar?" mostra os jeitos disponíveis; no 07c1 só "Vendo o roteiro em outra tela" (os outros entram com o 07c2/07c3). Ao escolher: cronômetro de gravação começa, etapa `gravando`.
- **Roteiro para consultar** (iPad, computador ou o próprio celular): lista do protótipo por cenário — aviso "diga CENÁRIO N ao chegar", grupos GANCHO / MÓDULO / FINAL com as palavras-chave, cada take com texto, headline, ação e "ver vídeo de referência"; tocar marca o take como feito (`roteiro.feitos`); A− / A+ para o tamanho da letra; cronômetro; "Voltar para a preparação" (pausa a gravação); "Terminei de gravar" (etapa `bruto`). As marcações aparecem nos outros aparelhos em alguns segundos.
- **Enviar o bruto** (iPhone): "Escolher no app Arquivos" (com uma dica curta de como salvar o vídeo da Fototeca em Arquivos, porque a Fototeca entrega uma versão recomprimida); um ou mais arquivos (.mov/.mp4, até 5 GB cada), enviados um de cada vez com progresso, retomando de onde parou se a internet cair ou o app fechar; tirar um arquivo da lista; "Ops, ainda estou gravando" (volta a `gravando`). Com pelo menos um bruto enviado: **Mandar para edição** (confirma a montagem escolhida no plano) → pedido de edição criado, etapa `gravado`, tela "Mandado para edição".
- **Entradas por etapa:** "Seu dia", ficha da gravação e card do produto levam à tela certa da sessão: preparando → preparação; pronto → "Como você vai gravar?"; gravando → roteiro para consultar ("Continuar a gravação"); bruto → envio ("Enviar o bruto"); gravado em diante → "Mandado para edição" (sem ação; os vídeos chegam na revisão do 07d).
- **Avulso:** "Enviar vídeo avulso" no Estúdio → produto (da lista, ou "sem produto" com nome livre), o que fazer (cortar pausas e erros; melhorar o áudio; headline, legenda e 5 hashtags; também 1–2 cortes curtos sem fala — os três primeiros marcados), observações → sessão `avulso` já em `bruto` → mesmo envio → Mandar para edição.
- **Vídeo único:** a sessão criada no 07b2 abre com o formato, "Como gravar" e as cenas editáveis (cada edição vira evento do DNA), "Começar a gravar" → mesmo roteiro para consultar (cenas na ordem, sem palavras-chave) → mesmo envio.
- **Brutos para editar** (Mais, só operador): sessões mandadas para edição ainda na fila, com produto, data, montagem/pedido e o botão "Baixar" de cada bruto (link temporário do plano 06, com o nome do arquivo). Até o plano 08, o Victor baixa e roda o pipeline do Mac como hoje.

**Não metas**
- Câmera no app (07c2) e roteiro flutuante (07c3).
- Processamento automático (plano 08); revisão dos vídeos (07d); placar e lixeira (07e).
- Apagar bruto enviado (vai para a lixeira no 07e).

**Antimetas**
- Perder um envio pela metade (fechar o app, internet caindo) ou mandar para edição sem bruto completo.
- Subir a versão recomprimida da Fototeca sem ela saber.
- Duplicar o pedido de edição (dois toques, dois aparelhos).

## 3. Restrições

- Base do 07b2: sessão no formato do protótipo (`config`/`roteiro`/`tempos`), salvamento com conferência de versão, RLS (dona e operador escrevem; mentora só lê), design system, Taste Skill na conferência visual (390/834/1280, claro e escuro), staging antes de prod.
- Envio: biblioteca e rotas do plano 06 (`/api/upload/*`, partes de 64 MiB, retomada, até 5 GB, `video/quicktime`/`video/mp4`); o app não cria nem muda `brutos` direto.
- Pedido de edição: tabela `jobs` (nasce `na_fila`; o andamento é do worker).
- Etapas do protótipo: `preparando` → `pronto` → `gravando` → `bruto` → `gravado` (→ `validando` → `validado`, do 07d).

## 4. Abordagens (escolhidas pelo Victor em 02/12)

1. **Marcações entre aparelhos:** reaproveitar o salvamento do 07b2; a tela de gravação busca a versão nova a cada ~5 s enquanto está aberta e visível. *Rejeitado:* Supabase Realtime (instantâneo, mas é um recurso novo para configurar e proteger, sem ganho real aqui).
2. **Etapas:** o salvamento passa a aceitar as etapas até `bruto`, com o banco recusando pulos sem sentido; "Mandar para edição" é uma ação do servidor que, junta, confere bruto enviado, cria o pedido de edição (sem duplicar) e marca `gravado`. *Rejeitado:* o app mudar a etapa livremente.
3. **Vários arquivos:** um de cada vez, com a biblioteca do plano 06; ao voltar, a tela mostra o que já subiu e continua.
4. **Brutos para editar:** lista em Mais só para o operador, com links temporários de download.

## 5. Como funciona (decidido)

- **Cronômetro da gravação** como no protótipo: `rec_ini` ao escolher o jeito de gravar, `rec_fim` em "Terminei de gravar", pausas em `pausas.rec` (voltar para a preparação, sair da tela), cada aparelho com o próprio cronômetro (regra do 07b2).
- **Avulso** no formato do protótipo: `tipo = avulso`, `config.pedido = {o_que: {cortes, audio, textos, curto}, obs}`, `produto_nome` livre quando sem produto.
- **Pedido de edição:** um por sessão enquanto estiver na fila ou processando; o worker do plano 08 lê a sessão (montagem, pedido) e os brutos.

## 6. Respostas às perguntas do revisor (decididas pelo Claude, para o Victor conferir)

- **Retomar o envio** quer dizer: enquanto o app está aberto, o envio continua sozinho depois de queda de internet; se o app fechar ou o iPhone descartar a aba, ao voltar ela escolhe o mesmo arquivo de novo e o envio continua de onde parou (a biblioteca do plano 06 reconhece o arquivo e pergunta ao servidor o que já chegou). Durante o envio o app pede para a tela não apagar (Wake Lock, iOS 16.4+) e avisa "Deixe o app aberto até terminar". Envio em segundo plano com a tela bloqueada não é possível numa página web (fica para o app nativo).
- **Pedido de edição antes do plano 08:** "Brutos para editar" ganha "Marcar como editado" (operador), que tira o pedido da fila (estado `pronto` do pedido) por uma função do banco só para quem escreve na creator; a lista mostra só os pedidos na fila. O plano 08 passa a fazer isso sozinho.
- **Mandar para edição** só libera quando todos os arquivos da lista terminaram de subir (os que falharam ou estão pela metade precisam terminar ou sair da lista); o servidor confere o mesmo: pelo menos um bruto enviado e nenhum bruto da sessão ainda `enviando`. Depois de mandado, enquanto o pedido está na fila, ela ainda pode "Adicionar outro arquivo" (esqueceu um): o arquivo entra no mesmo pedido.
- **Fototeca:** só a dica (com um passo a passo curto de "Salvar em Arquivos") na tela de envio; não há detecção nem bloqueio (não é confiável no iPhone).
- **Voltar para a preparação:** como no protótipo — a sessão volta a `preparando`, o cronômetro da gravação pausa e o da preparação continua; ao concluir de novo, "Como você vai gravar?" leva de volta à gravação, que continua de onde parou. O salvamento aceita qualquer etapa entre `preparando`, `pronto`, `gravando` e `bruto` (ele junta as ações de ~1 s, então "Concluir" + "Começar a gravar" chega como `preparando`→`gravando`; ajuste da conferência do preview); `bruto`→`gravado` só pela ação "Mandar para edição".

## 7. O que fica para o construtor

Rotas e componentes exatos, forma da ação "Mandar para edição" (função do banco ou rota), textos de ajuda e de erro, intervalo exato da atualização entre aparelhos, layout fino dentro do design system.
