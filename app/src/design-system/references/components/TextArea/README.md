# TextArea

Campo de texto de várias linhas com contador de caracteres.

- Passe `label`, `value`/`onChange` ou `defaultValue`, `maxLength` (mostra o contador "120/2200"), `rows`, `help`, `error`, `disabled`.
- Passar de `maxLength` não corta o texto: o contador vira erro e a borda fica `danger`, para a creator decidir o que tirar.
- Use para legendas (limite 2200), roteiros e motivos de reprovação (limite 280).
