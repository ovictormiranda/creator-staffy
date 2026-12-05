// Chaves dos objetos no bucket. Geradas só no servidor, sempre a partir de ids (uuid), nunca do nome do arquivo.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function id(valor: string): string {
  if (!UUID.test(valor)) throw new Error("id inválido para chave do R2");
  return valor;
}

/** Extensão aceita do bruto (`mov` ou `mp4`, minúscula), ou null. */
export function extensaoDeVideo(nome: string): "mov" | "mp4" | null {
  const m = /\.([A-Za-z0-9]+)$/.exec(nome);
  const ext = m?.[1].toLowerCase();
  return ext === "mov" || ext === "mp4" ? ext : null;
}

export function chaveBruto(
  creatorId: string,
  sessaoId: string,
  brutoId: string,
  nome: string,
): string {
  const ext = extensaoDeVideo(nome);
  if (!ext) throw new Error("extensão de vídeo não aceita");
  return `c/${id(creatorId)}/raw/${id(sessaoId)}/${id(brutoId)}.${ext}`;
}

export function chaveFinal(
  creatorId: string,
  sessaoId: string,
  videoId: string,
): string {
  return `c/${id(creatorId)}/final/${id(sessaoId)}/${id(videoId)}.mp4`;
}

export function chaveCapa(
  creatorId: string,
  sessaoId: string,
  videoId: string,
): string {
  return `c/${id(creatorId)}/capas/${id(sessaoId)}/${id(videoId)}.jpg`;
}

/** 09: foto do produto enviada por ela. */
export function chaveFotoProduto(
  creatorId: string,
  produtoId: string,
  fotoId: string,
): string {
  return `c/${id(creatorId)}/produtos/${id(produtoId)}/${id(fotoId)}.jpg`;
}

/** Valor do Content-Disposition para baixar com o nome dado (RFC 6266 + RFC 5987). */
export function nomeDeDownload(nome: string): string {
  const limpo =
    nome.replace(/[\u0000-\u001f\u007f]/g, "").trim() || "video.mp4";
  const ascii = limpo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ._()-]/g, "_");
  const utf8 = encodeURIComponent(limpo).replace(
    /['()*!]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}
