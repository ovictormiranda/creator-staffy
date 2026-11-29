# TimerCard

Cronômetro por etapa (preparação, gravação, edição, revisão) com iniciar, pausar, retomar e concluir, e o tempo somado do dia.

- Passe `stages` (padrão as quatro etapas), `defaultStage`, `today` (segundos por etapa, ex. `{Gravação: 3600}`), `title`, `onComplete(stage, seconds)`. `status` e `elapsed` só para documentação.
- Estados: pronto (Iniciar), contando (Pausar + Concluir), pausado (Retomar + Concluir), concluído (Nova sessão). Contando mostra um ponto `danger`, como gravação.
- A troca de etapa fica bloqueada enquanto conta.
- Abaixo de 720px os totais por etapa ficam em duas colunas; acima, em quatro.
