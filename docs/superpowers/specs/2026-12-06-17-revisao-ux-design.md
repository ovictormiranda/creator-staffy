# 17 — Revisão de UX e UI do app (tema claro)

Data: 06/12/2026 · Branch: `ux-17` · Aprovação: Victor (abordagem A + C)

## Por que

Telas mudaram nos planos 09–13 sem a conferência em staging e problemas passaram: texto maior que o botão
(curadoria e produto novo), textos confusos, botões que parecem link (seção Amostra). Victor quer o app inteiro
revisado "buscando melhorias de UX em todos os sentidos", com a régua visual de volta. Sucesso = a Vanessa usa o
dia a dia sem esbarrar em nada quebrado ou confuso, e os textos soam como ela gosta.

## Metas

**Fase 1 — diagnóstico (sem mexer no código do app)**
1. **Varredura automática (C):** um script que roda dentro de cada tela, no navegador do app (preview de staging
   com o login do Victor), em 390, 834 e 1280 px, e acusa: texto que vaza do contêiner (botão, chip, selo),
   rolagem horizontal da página, alvo de toque < 44 px (abaixo de 1200 px), imagem sem `alt`, botão/link sem nome
   acessível. O script fica no repositório (`app/scripts/varredura-ux.js`) para reusar nos próximos planos.
2. **Olhar tela por tela**, na ordem do dia dela: Estúdio → Produtos (lista, novo, página: amostra e curadoria) →
   Curadoria/roteiro da sessão → Gravação (teleprompter, envio) → Revisão dos vídeos → Acervo, Agenda, Avulso →
   Mais, Espaço, Entrar. Em cada uma: a varredura, os textos pela régua do `DESIGN.md` (você, verbos nos botões,
   títulos < 8 palavras, caixa de frase, sem exclamação/emoji, números em formato brasileiro) e o caminho (ação
   principal clara, quantos toques, o que parece clicável e não é, ou o contrário).
3. **Relatório** tela por tela: print, problema, regra que quebra, correção proposta; textos no formato
   "como está → como fica"; cada item com prioridade (quebra / confunde / polimento). Entregue como documento que
   o Victor e a Vanessa possam marcar (entra / muda / fica como está).

**Fase 2 — correções** (plano próprio, depois das marcações): executar o que foi marcado, com Taste/varredura no
preview antes do merge.

Já decididos para a fase 2: na curadoria, **"Criar manualmente"** e **"Pedir para o seu Staffy criar"**; botões
do produto novo sem vazar (feito no 16); seção Amostra sem botões com cara de link.

## Fora do escopo

- Tema escuro (decisão do Victor: deixar o claro impecável primeiro).
- Páginas públicas (site), worker, edição de vídeo.
- Funcionalidade nova; mudar fluxos inteiros sem a marcação deles.
- Tornar a varredura um teste automático no CI (precisa de login de teste no CI; fica para depois).

## Anti-metas

- Mudar texto ou jeito de tela de que a Vanessa gosta sem ela marcar.
- Relatório genérico ("melhorar a hierarquia") sem print e sem a correção concreta.
- Testar em prod ou criar dados em prod para o diagnóstico (só staging).

## Restrições

- Diagnóstico no preview de staging da `main` atual, logado como Victor (operador), no navegador do app;
  telas que dependem de dados (revisão, gravação) usam o que o staging já tem; o que faltar fica anotado.
- `DESIGN.md` é a régua; onde ele não cobre, vale o bom senso de quem usa no celular com uma mão.
- Nada de segredo no relatório (prints sem e-mails/códigos).

## Abordagens consideradas

- **A + C) Diagnóstico com varredura automática, marcação, depois correções (escolhida).** Ela aprova textos e
  jeito antes; a varredura não esquece tela nem largura. Custo: duas rodadas.
- B) Corrigir tela a tela direto pela régua. Mais rápido, mas arrisca trocar o que ela gosta (retrabalho).

## Deixado para quem executa

- Formato exato do relatório (documento vivo com prints) e como agrupar itens repetidos (ex.: o mesmo problema
  num componente aparece em várias telas → um item só, com a lista de telas).
- Limiares finos da varredura (tolerância de 1 px no vazamento, elementos ocultos ignorados).
