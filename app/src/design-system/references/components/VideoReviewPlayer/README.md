# VideoReviewPlayer

Revisão de um vídeo vertical 9:16: player, textos com versões e as decisões aprovar ou reprovar.

- Passe `src` e/ou `poster`, `title`, `duration` (segundos), `index` e `total` ("Vídeo 12 de 36"), `fields` (`{headline: [...], caption: [...], hashtags: [...]}`, cada um uma lista de versões), `status` (`pendente`, `carregando`, `aprovado`, `reprovado`, `arquivado`), `rejectReason`, e os callbacks `onPrev`, `onNext`, `onApprove`, `onReject({reasons, note})`, `onSave`, `onCopy`.
- Layout: abaixo de 1000px os textos ficam embaixo do player e a barra Reprovar/Aprovar fica fixa no rodapé, ao alcance do polegar. A partir de 1000px (iPad paisagem e desktop) os textos ficam ao lado.
- Navegação: botões anterior/próximo e swipe horizontal no vídeo. O play some enquanto toca e volta ao passar o dedo ou o mouse.
- "Aprovar" é o único `accent` da tela. "Reprovar" abre um sheet (modal no iPad e desktop) com motivo obrigatório: chips rápidos e um campo; "Outro" exige texto. "Confirmar reprovação" só habilita com motivo.
- "Salvar no aparelho" e "Copiar legenda + hashtags" confirmam com `toast`. Coloque um `ToastViewport` na raiz.
- Arquivado: só capa e textos, sem player nem edição; sobra "Copiar legenda + hashtags".
- Barra de progresso em `acid` sobre o painel; os tempos ficam sempre escritos ao lado.
- **Gerar com IA** em cada campo (headline, legenda, hashtags), igual ao `ScriptItemCard`: mostra "Gerando nova versão…", desabilita editar e trocar enquanto gera, e a versão nova entra no fim da navegação ("versão 3 de 3") marcada com `SourceTag` `ia`. Editar marca a versão como `editado`. A partir de 720px as ações ficam visíveis no campo (lápis + "IA"); no iPhone ficam no menu "…" do campo.
- `onGenerate(field, text, index)` deve devolver uma Promise com o texto novo (ou `{text, source}`); sem ela, o componente simula uma versão em 1,4 s. `fields` aceita versões como texto ou `{text, source}`.
- `generating` e `openMenu` (nome do campo) forçam esses estados, só para documentação.
