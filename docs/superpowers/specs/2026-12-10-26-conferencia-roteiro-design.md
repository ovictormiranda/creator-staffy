# 26 — Conferência do roteiro (antes de gravar)

Pedido do Victor em 10/12; 1º de 3 trabalhos (depois: coerência na edição, caminho C; formatos e cores).

## Por quê
Os vídeos da multiplicação às vezes ficam sem sentido, e a Vanessa edita muito o que a IA sugere (ou escreve os
ganchos sozinha). Antes de gravar é o momento mais barato de corrigir: um gancho fraco descoberto depois custa a
gravação inteira.

## O que ela vê
- Na preparação, ao lado de "Começar a gravar": **"Conferir roteiro"**. Vale para curadoria da IA, editada ou manual.
- O Staffy devolve:
  - **Nota de 0 a 10 com justificativa**: 2 a 3 frases — o que puxa para cima, o que puxa para baixo e qual ajuste
    mais sobe a nota (essa sugestão vem no topo da lista).
  - Quatro critérios com nota e uma frase: *ganchos prendem*, *corpo entrega a promessa*,
    *combinações contam história*, *CTAs fecham*; e um aviso de *variedade* quando há ganchos parecidos demais.
  - **Sugestões**, uma por item que precisa (gancho, módulo escolhido ou CTA): o texto sugerido e o porquê em uma
    frase. Ela **aceita** (vira a versão atual do item; "Anterior" volta) ou **recusa**. Nada muda sem ela aceitar.
  - **Módulos que faltam:** quando um gancho promete algo que nenhum módulo entrega (ex.: "3 formas de usar" sem os 3
    looks), o Staffy sugere módulos novos para ela aceitar. É assim que a curadoria manual (só ganchos) ganha
    módulos e CTAs que combinam.
- "Começar a gravar" sem conferir (ou com mudanças depois da última conferência) pergunta uma vez:
  "Quer conferir antes?" — **Conferir** / **Gravar assim mesmo**. Nunca bloqueia.
- A última nota fica visível no plano ("Nota 7,5 · conferido às 14:20"), marcada como "desatualizada" se ela mudou
  algo depois.

## Regras
- **A nota não depende do gosto dela.** A avaliação usa só critérios fixos (sem o histórico de aceites/recusas nem
  as edições dela). O gosto dela só muda o *estilo* das sugestões. Ela sempre pode gravar com nota baixa.
- **Aprende o gosto dela:** cada aceite/recusa vira evento (`conferencia_aceita` / `conferencia_recusada`, com antes e
  depois); as sugestões seguintes levam os últimos como exemplo do jeito dela, junto das edições que já usamos.
- **Marcas para o trabalho 2:** a conferência devolve, por item, o papel na história (abre, mostra, prova, detalhe,
  preço, fecha) e o que ele exige ("precisa dos 3 looks"); ficam guardados no item da sessão para a edição usar.
- Depois (com os dados do TikTok dela): a nota passa a citar números reais. Fora deste trabalho.

## Como (decisões do Claude)
- Duas chamadas de IA em sequência: **avaliador** (critérios fixos, sem preferências) → nota, problemas por item e
  marcas; **sugestor** (com o jeito dela) → um texto novo para cada problema e os módulos que faltam. Tempo-limite
  total dentro dos 120 s da rota; se o sugestor falhar, ela recebe a nota e os problemas sem as sugestões.
- Rota `POST /api/ia/conferir` (mesmo padrão e limite de uso das outras chamadas de IA); o resultado fica na sessão
  (`conferencia`: nota, critérios, quando, e uma assinatura dos textos para saber se ficou desatualizado).
- Aceitar usa as ações que já existem (`ia` no item, `novoModulo`), então o histórico de versões continua valendo.
- Mentora vê a nota, não confere nem aceita.

## Fora
Nota com números do TikTok; conferência automática sem ela pedir; mexer na edição (trabalho 2).
