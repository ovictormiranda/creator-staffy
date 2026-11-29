# Modal

Diálogo com título, conteúdo e ações no rodapé. Abaixo de 720px vira um sheet que sobe do rodapé; acima, um modal centralizado. O conteúdo é o mesmo.

- Passe `open`, `title`, `description` (opcional), `children`, `actions` (array de `Button`, com a ação principal por último) e `onClose`.
- `variant`: `auto` (padrão), `sheet` ou `modal` para forçar. `contained` posiciona dentro do pai em vez da tela (use só em previews).
- No sheet as ações ficam empilhadas e em largura total, com a principal embaixo, perto do polegar. No modal ficam à direita, lado a lado.
- Esc e toque fora fecham. O foco vai para o primeiro campo e volta para onde estava ao fechar.
- Uma decisão por modal. Se o conteúdo precisa rolar muito, é uma tela, não um modal.
