// Medições do teste do aparelho no navegador (07c0). Cada uma devolve um resultado anotado, nunca trava
// o teste, e deixa câmera e microfone desligados quando termina.
import { escolherFormato, restricoesDaCamera } from "./capacidades";
import type { Ambiente, AoVivo, Camera, Gravacao } from "./tipos";

type Medidas = { largura: number; altura: number; duracaoS: number };
export type JanelaAberta = {
  fechar(): void;
  aberta(): boolean;
  botoes(): string[];
};
export type JanelaPreparada = JanelaAberta & {
  video: HTMLVideoElement;
  entrar(): Promise<void>;
};
type VideoWebkit = HTMLVideoElement & {
  webkitSupportsPresentationMode?: (modo: string) => boolean;
  webkitSetPresentationMode?: (modo: string) => void;
  webkitPresentationMode?: string;
};

const BOTOES = [
  "nexttrack",
  "previoustrack",
  "seekforward",
  "seekbackward",
  "play",
  "pause",
] as const;
const curto = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).slice(0, 200);

export async function abrirCamera(
  md: MediaDevices | undefined = globalThis.navigator?.mediaDevices,
): Promise<{ camera: Camera; stream: MediaStream | null }> {
  if (!md?.getUserMedia)
    return { camera: { estado: "nao_suportado" }, stream: null };
  const pedido = restricoesDaCamera();
  let microfone: Camera["microfone"];
  let stream: MediaStream;
  try {
    try {
      stream = await md.getUserMedia(pedido);
    } catch (e) {
      // sem microfone (ou negado) não pode passar por câmera ruim: tenta só o vídeo
      const nome = (e as { name?: string }).name;
      if (
        nome !== "NotAllowedError" &&
        nome !== "NotFoundError" &&
        nome !== "NotReadableError"
      )
        throw e;
      stream = await md.getUserMedia({ video: pedido.video });
      microfone = nome === "NotAllowedError" ? "negado" : "nao_suportado";
    }
  } catch (e) {
    const nome = (e as { name?: string }).name;
    if (nome === "NotAllowedError" || nome === "SecurityError")
      return { camera: { estado: "negado" }, stream: null };
    if (
      nome === "NotFoundError" ||
      nome === "OverconstrainedError" ||
      nome === "NotReadableError"
    )
      return { camera: { estado: "nao_suportado" }, stream: null };
    return { camera: { estado: "erro", erro: curto(e) }, stream: null };
  }
  const faixa = stream.getVideoTracks()[0];
  const s = faixa.getSettings();
  const c = faixa.getCapabilities?.() as
    | {
        width?: { max?: number };
        height?: { max?: number };
        frameRate?: { max?: number };
      }
    | undefined;
  const camera: Camera = {
    estado: "ok",
    largura: s.width,
    altura: s.height,
    qps: s.frameRate,
  };
  if (c?.width?.max) camera.maxLargura = c.width.max;
  if (c?.height?.max) camera.maxAltura = c.height.max;
  if (c?.frameRate?.max) camera.maxQps = c.frameRate.max;
  if (microfone) camera.microfone = microfone;
  return { camera, stream };
}

/** Lê largura, altura e duração do arquivo gravado (o que o aparelho gravou de verdade). */
export function medirArquivo(blob: Blob): Promise<Medidas> {
  return new Promise((ok, falha) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(blob);
    const fim = (f: () => void) => {
      clearTimeout(t);
      URL.revokeObjectURL(url);
      f();
    };
    const t = setTimeout(() => fim(() => falha(new Error("tempo"))), 5000);
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () =>
      fim(() =>
        ok({
          largura: v.videoWidth,
          altura: v.videoHeight,
          duracaoS: v.duration,
        }),
      );
    v.onerror = () => fim(() => falha(new Error("arquivo")));
    v.src = url;
  });
}

export async function gravarAmostra(
  stream: MediaStream,
  ms = 10_000,
  Rec: typeof MediaRecorder | undefined = globalThis.MediaRecorder,
  medir: (b: Blob) => Promise<Medidas> = medirArquivo,
): Promise<{ gravacao: Gravacao; blob: Blob | null }> {
  if (!Rec) return { gravacao: { estado: "nao_suportado" }, blob: null };
  const formato = escolherFormato((t) => Rec.isTypeSupported?.(t) ?? false);
  if (!formato) return { gravacao: { estado: "nao_suportado" }, blob: null };
  try {
    const rec = new Rec(stream, {
      mimeType: formato,
      videoBitsPerSecond: 12_000_000,
    });
    const pedacos: Blob[] = [];
    const parado = new Promise<void>((ok) => {
      rec.ondataavailable = (e) => {
        if (e.data.size) pedacos.push(e.data);
      };
      rec.onstop = () => ok();
    });
    rec.start(1000);
    setTimeout(() => rec.stop(), ms);
    await parado;
    const blob = new Blob(pedacos, { type: formato });
    const m = await medir(blob).catch(() => null);
    const duracaoS =
      m && Number.isFinite(m.duracaoS) && m.duracaoS > 0
        ? Math.round(m.duracaoS * 10) / 10
        : ms / 1000;
    const gravacao: Gravacao = {
      estado: "ok",
      formato,
      duracaoS,
      bytes: blob.size,
      mbps: Math.round((blob.size * 8) / duracaoS / 1e5) / 10,
    };
    if (m) Object.assign(gravacao, { largura: m.largura, altura: m.altura });
    return { gravacao, blob };
  } catch (e) {
    return { gravacao: { estado: "erro", erro: curto(e) }, blob: null };
  }
}

export function pararTudo(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}

export function suportaJanela(
  doc: Document = document,
  video?: HTMLVideoElement,
): boolean {
  if (
    (doc as Document & { pictureInPictureEnabled?: boolean })
      .pictureInPictureEnabled
  )
    return true;
  const v = (video ?? doc.createElement?.("video")) as VideoWebkit | undefined;
  return (
    typeof v?.webkitSupportsPresentationMode === "function" &&
    v.webkitSupportsPresentationMode("picture-in-picture")
  );
}

/**
 * Janelinha flutuante: o iPhone só deixa vídeo por cima de outros apps, então o conteúdo é desenhado num
 * canvas e vira um vídeo mudo. Tudo é preparado antes (o vídeo já tocando, visível na tela como prévia),
 * para o toque em "Abrir" só pedir a janelinha, sem esperar nada: o iPhone exige o gesto na hora.
 */
export async function prepararJanela(
  desenhar: (ctx: CanvasRenderingContext2D, t: number) => void,
  doc: Document = document,
  sessao: MediaSession | undefined = globalThis.navigator?.mediaSession,
): Promise<JanelaPreparada> {
  const canvas = doc.createElement("canvas") as HTMLCanvasElement & {
    captureStream(qps?: number): MediaStream;
  };
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  const inicio = Date.now();
  const quadro = () => desenhar(ctx, Math.floor((Date.now() - inicio) / 1000));
  quadro();
  const stream = canvas.captureStream(10);
  const video = doc.createElement("video") as VideoWebkit;
  video.muted = true;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.srcObject = stream;
  const relogio = setInterval(quadro, 250);
  const tocados: string[] = [];
  for (const b of BOTOES) {
    try {
      sessao?.setActionHandler(b as MediaSessionAction, () => {
        if (!tocados.includes(b)) tocados.push(b);
      });
    } catch {
      // botão que o aparelho não oferece
    }
  }
  const d = doc as Document & {
    pictureInPictureElement?: unknown;
    exitPictureInPicture?: () => Promise<void>;
  };
  await video.play().catch(() => {});
  return {
    video,
    entrar() {
      if (d.pictureInPictureEnabled && video.requestPictureInPicture)
        return video.requestPictureInPicture().then(() => {});
      try {
        video.webkitSetPresentationMode?.("picture-in-picture");
        return Promise.resolve();
      } catch (e) {
        return Promise.reject(e);
      }
    },
    aberta: () =>
      d.pictureInPictureElement === video ||
      video.webkitPresentationMode === "picture-in-picture",
    botoes: () => [...tocados],
    fechar() {
      clearInterval(relogio);
      if (d.pictureInPictureElement === video)
        void d.exitPictureInPicture?.().catch(() => {});
      else if (video.webkitPresentationMode === "picture-in-picture")
        video.webkitSetPresentationMode?.("inline");
      for (const b of BOTOES) {
        try {
          sessao?.setActionHandler(b as MediaSessionAction, null);
        } catch {
          // idem
        }
      }
      stream.getTracks().forEach((t) => t.stop());
      video.remove();
    },
  };
}

export async function lerAmbiente(
  nav: Navigator = navigator,
  win: Window = window,
): Promise<Ambiente> {
  const standalone =
    (nav as Navigator & { standalone?: boolean }).standalone === true ||
    win.matchMedia?.("(display-mode: standalone)").matches === true;
  let livreMB: number | null = null;
  try {
    const e = await nav.storage?.estimate();
    if (e?.quota !== undefined)
      livreMB = Math.round((e.quota - (e.usage ?? 0)) / 1e6);
  } catch {
    // sem estimativa
  }
  return {
    ua: nav.userAgent.slice(0, 300),
    standalone,
    telaL: win.screen.width,
    telaA: win.screen.height,
    livreMB,
    wakeLock: "wakeLock" in nav,
  };
}

export function aoVivo(
  nav: Navigator = navigator,
  Rec: typeof MediaRecorder | undefined = globalThis.MediaRecorder,
  doc: Document = document,
  video?: HTMLVideoElement,
): AoVivo {
  return {
    camera: typeof nav.mediaDevices?.getUserMedia === "function",
    gravador:
      !!Rec &&
      escolherFormato((t) => Rec.isTypeSupported?.(t) ?? false) !== null,
    janela: suportaJanela(doc, video),
    armazenamento: typeof nav.storage?.getDirectory === "function",
  };
}
