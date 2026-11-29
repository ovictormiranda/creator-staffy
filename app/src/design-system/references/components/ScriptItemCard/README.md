# ScriptItemCard

Card de um item do roteiro (gancho, módulo ou CTA) com várias versões para trocar, editar ou gerar com IA.

- Passe `kind` (`gancho`, `modulo`, `cta`), `label` ("Gancho 1"), `title` (o tipo, ex. "Âncora de preço"), `versions` (`{text, headline, firstSecond, source}`), `defaultIndex`, `required`, `inUse`, `reference` (`{label, href}`) e callbacks `onChange(versions, index)`, `onGenerate(version)` (pode devolver uma Promise com a nova versão), `onRemove`, `onMoveUp`, `onMoveDown`.
- Headline e "Ação do 1º segundo" só aparecem em ganchos.
- Navegação: "Anterior", "versão 2 de 5", "Trocar". Editar abre os campos no próprio card; salvar marca a versão como `editado`. IA mostra "Gerando nova versão…" e pula para a versão nova, marcada `ia`.
- `required` mostra o chip "Obrigatório" e bloqueia a remoção (ex.: módulo de tamanhos).
- Abaixo de 720px, Editar, IA, mover e remover vão para o menu "…"; a troca de versão fica sempre visível. No desktop aparece a alça para arrastar.
- `state` (`editing` ou `generating`) força um estado, só para documentação.
- Para a lista com reordenação use `ScriptItemList` com `items` (as mesmas props por item) e `onReorder`.
