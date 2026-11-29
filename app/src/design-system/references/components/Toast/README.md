# Toast

Aviso curto e temporário no painel escuro: sucesso, erro ou informação, com ação opcional como "Desfazer".

- Dispare com `CreatorStaffy.toast({ tone, message, action, onAction, duration })` e coloque um `ToastViewport` uma vez na raiz do app. `duration: 0` deixa fixo.
- Também pode renderizar `Toast` direto, com `tone`, `message`, `action`, `onAction`, `onClose`.
- Posição: rodapé central no iPhone (acima da TabBar), rodapé no iPad e canto inferior direito no desktop. No máximo 3 empilhados; o mais novo embaixo.
- Mensagem em uma frase, no passado ("Legenda copiada"). Erro diz o que fazer ("Sem conexão. Tente de novo.").
- Ícone: sucesso em `acid`, erro em `danger`, info em `on-panel`. O texto nunca depende só da cor.
