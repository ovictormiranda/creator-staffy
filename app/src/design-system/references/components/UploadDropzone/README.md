# UploadDropzone

Área para enviar vídeos: arrastar e soltar no desktop, botão grande no toque (no iPhone e no iPad abre a galeria ou os Arquivos).

- Passe `onFiles(files)`, `accept` (padrão `video/*`), `multiple` (padrão sim), `maxSize` (padrão 3 GB), `help`, `error`, `disabled`, `buttonLabel`.
- Valida tipo e tamanho antes de chamar `onFiles` e mostra o erro com o nome do arquivo.
- O título muda sozinho: "Arraste os vídeos para cá" com mouse (≥ 1200px) e "Envie seus vídeos" no toque.
- Depois de escolher, mostre um `UploadProgress` por arquivo logo abaixo.
