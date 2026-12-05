import { gravarTake, taxaPara } from "./camera";
import type { Escritor } from "./guarda";

class RecFalso {
  static ultimo: RecFalso;
  state: "inactive" | "recording" = "inactive";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  stops = 0;
  constructor(
    public stream: MediaStream,
    public opcoes: MediaRecorderOptions,
  ) {
    RecFalso.ultimo = this;
  }
  start(fatia: number) {
    this.state = "recording";
    this.fatia = fatia;
  }
  fatia = 0;
  emitir(t: string) {
    this.ondataavailable?.({ data: new Blob([t]) });
  }
  stop() {
    this.stops++;
    this.state = "inactive";
    this.emitir("fim");
    this.onstop?.();
  }
}
const Rec = RecFalso as unknown as typeof MediaRecorder;
const stream = {} as MediaStream;

function escritorLento() {
  const recebidos: string[] = [];
  const e: Escritor = {
    escrever: vi.fn(async (b: Blob) => {
      await new Promise((r) => setTimeout(r, 5));
      recebidos.push(await b.text());
    }),
    fechar: vi.fn(async () => new File([], "x")),
    abortar: vi.fn(async () => {}),
  };
  return { e, recebidos };
}

it("taxa pedida pela resolução", () => {
  expect(taxaPara(3840, 2160)).toBe(40_000_000);
  expect(taxaPara(2160, 3840)).toBe(40_000_000);
  expect(taxaPara(1920, 1080)).toBe(16_000_000);
  expect(taxaPara()).toBe(16_000_000);
});

it("grava em pedaços de 1 s, na ordem, e mede a duração pelo relógio", async () => {
  const { e, recebidos } = escritorLento();
  let t = 0;
  const g = gravarTake(stream, e, {
    formato: "video/mp4",
    taxa: 40_000_000,
    Rec,
    agora: () => t,
  });
  expect(RecFalso.ultimo.opcoes).toEqual({
    mimeType: "video/mp4",
    videoBitsPerSecond: 40_000_000,
  });
  expect(RecFalso.ultimo.fatia).toBe(1000);
  RecFalso.ultimo.emitir("a");
  RecFalso.ultimo.emitir("b");
  t = 9000;
  const r = await g.parar();
  expect(recebidos).toEqual(["a", "b", "fim"]);
  expect(r).toEqual({ duracaoS: 9, bytes: 5 });
});

it("parar duas vezes não chama stop de novo", async () => {
  const { e } = escritorLento();
  const g = gravarTake(stream, e, {
    formato: "video/mp4",
    taxa: 16_000_000,
    Rec,
    agora: () => 0,
  });
  await g.parar();
  await g.parar();
  expect(RecFalso.ultimo.stops).toBe(1);
});

it("cancelar para e apaga o que foi escrito", async () => {
  const { e } = escritorLento();
  const g = gravarTake(stream, e, {
    formato: "video/mp4",
    taxa: 16_000_000,
    Rec,
    agora: () => 0,
  });
  await g.cancelar();
  expect(e.abortar).toHaveBeenCalled();
});
