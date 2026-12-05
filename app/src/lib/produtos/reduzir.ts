// 09: reduz a foto no aparelho antes de subir (lado maior 1600 px, JPEG), para caber no limite da rota.
export function medidasReduzidas(
  largura: number,
  altura: number,
  lado = 1600,
): { largura: number; altura: number } {
  const f = Math.min(1, lado / Math.max(largura, altura));
  return { largura: Math.round(largura * f), altura: Math.round(altura * f) };
}

interface Ferramentas<T> {
  abrir(f: Blob): Promise<{ largura: number; altura: number; imagem: T }>;
  desenhar(
    imagem: T,
    largura: number,
    altura: number,
    qualidade: number,
  ): Promise<Blob>;
}

const doNavegador: Ferramentas<ImageBitmap> = {
  async abrir(f) {
    const imagem = await createImageBitmap(f, {
      imageOrientation: "from-image",
    });
    return { largura: imagem.width, altura: imagem.height, imagem };
  },
  async desenhar(imagem, largura, altura, qualidade) {
    const canvas = document.createElement("canvas");
    canvas.width = largura;
    canvas.height = altura;
    canvas.getContext("2d")!.drawImage(imagem, 0, 0, largura, altura);
    imagem.close();
    return new Promise((ok, falha) =>
      canvas.toBlob(
        (b) => (b ? ok(b) : falha(new Error("foto"))),
        "image/jpeg",
        qualidade,
      ),
    );
  },
};

export async function reduzirImagem<T = ImageBitmap>(
  f: Blob,
  lado = 1600,
  ferramentas: Ferramentas<T> = doNavegador as unknown as Ferramentas<T>,
): Promise<Blob> {
  const { largura, altura, imagem } = await ferramentas.abrir(f);
  const m = medidasReduzidas(largura, altura, lado);
  return ferramentas.desenhar(imagem, m.largura, m.altura, 0.85);
}
