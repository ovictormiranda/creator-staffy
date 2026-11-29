# Teleprompter

Teleprompter de tela cheia para gravar: sempre escuro, texto grande, rolagem automática ou manual, e o roteiro com checklist do que já foi gravado.

- Passe `scenes` (`{label, title, text, done}`; o texto é quebrado em linhas por `\n`), `defaultScene`, `fontSize` (28 a 64, padrão 40), `speed` (1 a 10), `mode` (`auto` ou `manual`), `onExit`, `onToggleDone(index, done)`, `hideAfter` (ms para esconder as barras, padrão 2500).
- Fica escuro nos dois temas: o componente se marca com `data-theme="dark"`. Texto `on-panel` sobre `ground` escuro.
- A linha atual fica com fundo sutil e marcador lateral `acid`; o texto nunca é acid. As outras linhas ficam a 50% para guiar o olho.
- Toque em qualquer lugar do texto pausa ou continua (modo auto). No modo manual a creator rola com o dedo e a linha atual acompanha.
- As barras de cima (cena, cronômetro, sair) e de baixo (A− / A+, velocidade, auto/manual, play) se escondem sozinhas durante a rolagem e voltam ao tocar.
- A partir de 1000px o roteiro fica numa coluna à esquerda; abaixo disso abre por um botão de lista. O quadrado do checkbox tem 32px, mas a área de toque tem 56 × 48px; o resto da linha (rótulo e título) é um botão de altura cheia que abre a cena. Não há área morta na linha.
- A linha atual tem um único destaque: o marcador lateral `acid` dentro do bloco realçado. Não há outro marcador na borda da tela.
- Ocupa 100% da altura do pai: coloque-o numa tela inteira.
