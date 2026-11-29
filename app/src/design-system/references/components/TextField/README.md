# TextField

Campo de texto de uma linha com label, ajuda, erro e desabilitado; 48px de altura no toque e 40px no desktop.

- Passe `label` (sempre visível, nunca só placeholder), `value`/`onChange` ou `defaultValue`, e opcionalmente `help`, `error`, `icon`, `optional`, `disabled` e qualquer prop de `<input>`.
- `error` troca a ajuda pela mensagem com ícone de alerta e pinta a borda de `danger`; a mensagem diz como corrigir ("Use só letras e números").
- A borda usa `muted` para passar de 3:1 sobre `paper`. Foco: 2px `focus-ring`.
- Fonte do input em 16px abaixo de 1200px, para o iPhone não dar zoom ao focar.
