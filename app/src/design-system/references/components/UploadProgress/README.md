# UploadProgress

Linha de envio de um arquivo grande: nome, barra, porcentagem, tamanho enviado, tempo restante e ações.

- Passe `name`, `size` e `loaded` (bytes), `status` (`uploading`, `paused`, `done`, `error`), `eta` (segundos), `error` (mensagem) e os callbacks `onPause`, `onResume`, `onCancel`, `onRetry`.
- Feito para vídeos de 1 a 3 GB: mostre tempo restante e permita pausar. Em erro, o progresso fica guardado e "Tentar de novo" continua de onde parou.
- A barra é `ink` (pausada `muted`, erro `danger`); `acid` fica livre para o destaque da tela.
- Botões de 48px no toque. Empilhe as linhas com `space-2`.
