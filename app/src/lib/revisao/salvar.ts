// "Salvar no iPhone": o vídeo editado abre o menu de compartilhar do iPhone com o arquivo ("Salvar vídeo" → Fotos).
// Sem esse menu (computador) ou para o bruto (grande demais para a memória do Safari), baixa pelo link da mídia.
// O Safari só abre o menu logo depois do toque: se o download demorou e ele recusar (NotAllowedError), o arquivo
// fica guardado e o próximo toque abre o menu na hora ("tocar_de_novo").
export type ResultadoSalvar =
  "compartilhado" | "baixado" | "cancelado" | "tocar_de_novo";
export interface DepsSalvar {
  /** null quando o arquivo é grande demais para a memória do Safari (aí baixa pelo link). */
  buscar(url: string): Promise<Blob | null>;
  podeCompartilhar(arquivo: File): boolean;
  compartilhar(arquivo: File): Promise<void>;
  irPara(url: string): void;
}

const depsDoNavegador = (): DepsSalvar => ({
  async buscar(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`mídia ${r.status}`);
    if (Number(r.headers.get("content-length")) > MAX_NA_MEMORIA) {
      await r.body?.cancel();
      return null;
    }
    return r.blob();
  },
  podeCompartilhar: (f) =>
    typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [f] }),
  compartilhar: (f) => navigator.share({ files: [f] }),
  irPara: (url) => {
    window.location.href = url;
  },
});

const MAX_NA_MEMORIA = 150 * 1024 * 1024;
let guardado: { id: string; arquivo: File } | null = null;

export async function salvarNoIphone(
  item: { id: string; nome: string },
  tipo: "video" | "bruto" = "video",
  deps: DepsSalvar = depsDoNavegador(),
): Promise<ResultadoSalvar> {
  const url = `/api/media/${tipo}/${item.id}?baixar=1`;
  const teste = new File([], "x.mp4", { type: "video/mp4" });
  if (tipo === "bruto" || !deps.podeCompartilhar(teste)) {
    deps.irPara(url);
    return "baixado";
  }
  let arquivo = guardado?.id === item.id ? guardado.arquivo : null;
  if (!arquivo) {
    const blob = await deps.buscar(url);
    if (!blob) {
      deps.irPara(url);
      return "baixado";
    }
    const nome = /\.\w{2,4}$/.test(item.nome) ? item.nome : `${item.nome}.mp4`;
    arquivo = new File([blob], nome, { type: blob.type || "video/mp4" });
    guardado = { id: item.id, arquivo }; // só o último, para não acumular vídeos na memória
  }
  try {
    await deps.compartilhar(arquivo);
    guardado = null;
    return "compartilhado";
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError")
      return "cancelado";
    if (e instanceof DOMException && e.name === "NotAllowedError")
      return "tocar_de_novo";
    guardado = null;
    throw e;
  }
}
