// Gravador de um take (07c2): MediaRecorder em pedaços de 1 s, cada pedaço escrito na hora no
// armazenamento do aparelho (guarda.ts). A duração vem do relógio, não dos metadados do arquivo.
import type { Escritor } from "./guarda";

/** 4K pede 40 Mb/s; o resto, 16 Mb/s. O aparelho pode entregar menos; o app anota o que veio. */
export function taxaPara(largura?: number, altura?: number): number {
  return largura && altura && Math.min(largura, altura) >= 2160
    ? 40_000_000
    : 16_000_000;
}

export interface TakeGravando {
  parar(): Promise<{ duracaoS: number; bytes: number }>;
  cancelar(): Promise<void>;
}

export function gravarTake(
  stream: MediaStream,
  escritor: Escritor,
  opcoes: {
    formato: string;
    taxa: number;
    Rec?: typeof MediaRecorder;
    agora?: () => number;
  },
): TakeGravando {
  const Rec = opcoes.Rec ?? globalThis.MediaRecorder;
  const agora = opcoes.agora ?? (() => performance.now());
  const rec = new Rec(stream, {
    mimeType: opcoes.formato,
    videoBitsPerSecond: opcoes.taxa,
  });
  const inicio = agora();
  let bytes = 0;
  let escritas: Promise<void> = Promise.resolve();
  let fim: { duracaoS: number; bytes: number } | null = null;
  const parado = new Promise<void>((ok) => {
    rec.onstop = () => ok();
  });
  rec.ondataavailable = (e) => {
    if (!e.data.size) return;
    bytes += e.data.size;
    const pedaco = e.data;
    escritas = escritas.then(() => escritor.escrever(pedaco));
  };
  rec.start(1000);

  async function parar() {
    if (fim) return fim;
    const duracaoS = Math.round((agora() - inicio) / 100) / 10;
    if (rec.state !== "inactive") rec.stop();
    await parado;
    await escritas;
    fim = { duracaoS, bytes };
    return fim;
  }
  return {
    parar,
    async cancelar() {
      await parar().catch(() => {});
      await escritor.abortar();
    },
  };
}
