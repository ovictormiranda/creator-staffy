import {
  abrirCamera,
  aoVivo,
  gravarAmostra,
  lerAmbiente,
  pararTudo,
  prepararJanela,
  suportaJanela,
} from "./medir";

function faixa(
  settings: Record<string, number>,
  caps?: Record<string, { max: number }>,
) {
  return {
    kind: "video",
    stop: vi.fn(),
    getSettings: () => settings,
    ...(caps ? { getCapabilities: () => caps } : {}),
  };
}
function streamCom(...faixas: ReturnType<typeof faixa>[]) {
  return {
    getTracks: () => faixas,
    getVideoTracks: () => faixas,
  } as unknown as MediaStream;
}
function erroDom(name: string) {
  return Object.assign(new Error(name), { name });
}

describe("abrirCamera", () => {
  it("anota o que o aparelho entregou e o máximo que ele diz aceitar", async () => {
    const s = streamCom(
      faixa(
        { width: 1920, height: 1080, frameRate: 60 },
        { width: { max: 3840 }, height: { max: 2160 }, frameRate: { max: 60 } },
      ),
    );
    const md = {
      getUserMedia: vi.fn(async () => s),
    } as unknown as MediaDevices;
    const r = await abrirCamera(md);
    expect(r.camera).toEqual({
      estado: "ok",
      largura: 1920,
      altura: 1080,
      qps: 60,
      maxLargura: 3840,
      maxAltura: 2160,
      maxQps: 60,
    });
    expect(r.stream).toBe(s);
  });
  it("sem getCapabilities segue sem o máximo", async () => {
    const md = {
      getUserMedia: async () =>
        streamCom(faixa({ width: 1280, height: 720, frameRate: 30 })),
    } as unknown as MediaDevices;
    expect((await abrirCamera(md)).camera).toEqual({
      estado: "ok",
      largura: 1280,
      altura: 720,
      qps: 30,
    });
  });
  it("microfone negado não derruba a câmera: tenta só o vídeo e anota o microfone", async () => {
    const s = streamCom(faixa({ width: 1280, height: 720, frameRate: 30 }));
    const md = {
      getUserMedia: vi.fn(async (c: MediaStreamConstraints) => {
        if (c.audio) throw erroDom("NotAllowedError");
        return s;
      }),
    } as unknown as MediaDevices;
    const r = await abrirCamera(md);
    expect(r.camera).toEqual({
      estado: "ok",
      largura: 1280,
      altura: 720,
      qps: 30,
      microfone: "negado",
    });
    expect(r.stream).toBe(s);
  });
  it("permissão negada vira negado, sem câmera vira não suportado", async () => {
    const negado = await abrirCamera({
      getUserMedia: async () => {
        throw erroDom("NotAllowedError");
      },
    } as unknown as MediaDevices);
    expect(negado).toEqual({ camera: { estado: "negado" }, stream: null });
    const sem = await abrirCamera({
      getUserMedia: async () => {
        throw erroDom("NotFoundError");
      },
    } as unknown as MediaDevices);
    expect(sem.camera.estado).toBe("nao_suportado");
    expect((await abrirCamera(undefined)).camera.estado).toBe("nao_suportado");
    const outro = await abrirCamera({
      getUserMedia: async () => {
        throw new Error("quebrou");
      },
    } as unknown as MediaDevices);
    expect(outro.camera).toEqual({ estado: "erro", erro: "quebrou" });
  });
});

describe("gravarAmostra", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  class RecFalso {
    static isTypeSupported = (t: string): boolean => t === "video/mp4";
    static ultimo: RecFalso;
    ondataavailable: ((e: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    constructor(
      public stream: MediaStream,
      public opcoes: MediaRecorderOptions,
    ) {
      RecFalso.ultimo = this;
    }
    start() {}
    stop() {
      this.ondataavailable?.({ data: new Blob([new Uint8Array(15_000_000)]) });
      this.onstop?.();
    }
  }

  it("grava 10 s no melhor formato e calcula a taxa", async () => {
    const p = gravarAmostra(
      streamCom(),
      undefined,
      RecFalso as unknown as typeof MediaRecorder,
      async () => ({ largura: 1080, altura: 1920, duracaoS: 10 }),
    );
    await vi.advanceTimersByTimeAsync(10_000);
    const r = await p;
    expect(RecFalso.ultimo.opcoes).toEqual({
      mimeType: "video/mp4",
      videoBitsPerSecond: 12_000_000,
    });
    expect(r.gravacao).toEqual({
      estado: "ok",
      formato: "video/mp4",
      largura: 1080,
      altura: 1920,
      duracaoS: 10,
      bytes: 15_000_000,
      mbps: 12,
    });
    expect(r.blob?.size).toBe(15_000_000);
  });
  it("duração desconhecida usa o tempo gravado", async () => {
    const p = gravarAmostra(
      streamCom(),
      5000,
      RecFalso as unknown as typeof MediaRecorder,
      async () => ({ largura: 720, altura: 1280, duracaoS: Infinity }),
    );
    await vi.advanceTimersByTimeAsync(5000);
    expect((await p).gravacao.duracaoS).toBe(5);
  });
  it("sem gravador ou sem formato não suportado", async () => {
    expect((await gravarAmostra(streamCom(), 10, undefined)).gravacao).toEqual({
      estado: "nao_suportado",
    });
    class SemFormato extends RecFalso {
      static isTypeSupported = () => false;
    }
    expect(
      (
        await gravarAmostra(
          streamCom(),
          10,
          SemFormato as unknown as typeof MediaRecorder,
        )
      ).gravacao,
    ).toEqual({ estado: "nao_suportado" });
  });
});

it("pararTudo desliga toda faixa e aceita nada", () => {
  const a = faixa({});
  const b = faixa({});
  pararTudo(streamCom(a, b));
  expect(a.stop).toHaveBeenCalled();
  expect(b.stop).toHaveBeenCalled();
  expect(() => pararTudo(null)).not.toThrow();
});

describe("janela flutuante", () => {
  it("detecta pelo padrão ou pelo caminho do Safari", () => {
    expect(
      suportaJanela({ pictureInPictureEnabled: true } as unknown as Document),
    ).toBe(true);
    const webkit = {
      webkitSupportsPresentationMode: (m: string) => m === "picture-in-picture",
    } as unknown as HTMLVideoElement;
    expect(
      suportaJanela(
        { pictureInPictureEnabled: false } as unknown as Document,
        webkit,
      ),
    ).toBe(true);
    expect(
      suportaJanela({} as unknown as Document, {} as HTMLVideoElement),
    ).toBe(false);
  });

  function docFalso() {
    const tracks = [{ stop: vi.fn() }];
    const video = {
      style: {} as Record<string, string>,
      muted: false,
      playsInline: false,
      srcObject: null as unknown,
      play: vi.fn(async () => {}),
      requestPictureInPicture: vi.fn(async () => {
        doc.pictureInPictureElement = video;
      }),
      remove: vi.fn(),
      setAttribute: vi.fn(),
    };
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({}),
      captureStream: vi.fn(() => ({ getTracks: () => tracks })),
    };
    const doc = {
      pictureInPictureEnabled: true,
      pictureInPictureElement: null as unknown,
      exitPictureInPicture: vi.fn(async () => {
        doc.pictureInPictureElement = null;
      }),
      createElement: (t: string) => (t === "canvas" ? canvas : video),
      body: { appendChild: vi.fn() },
    };
    return { doc, video, canvas, tracks };
  }

  it("prepara antes do toque e entra na janelinha sem esperar nada (o iPhone exige o gesto)", async () => {
    const { doc, video, canvas, tracks } = docFalso();
    const handlers: Record<string, (() => void) | null> = {};
    const ms = {
      setActionHandler: (n: string, h: (() => void) | null) => {
        handlers[n] = h;
      },
    } as unknown as MediaSession;
    const desenhar = vi.fn();
    const h = await prepararJanela(desenhar, doc as unknown as Document, ms);
    expect(canvas.width).toBe(960);
    expect(canvas.height).toBe(540);
    expect(desenhar).toHaveBeenCalled();
    expect(video.play).toHaveBeenCalled();
    expect(h.video).toBe(video);
    expect(h.aberta()).toBe(false);
    const p = h.entrar();
    expect(video.requestPictureInPicture).toHaveBeenCalled();
    await p;
    expect(h.aberta()).toBe(true);
    handlers.nexttrack?.();
    handlers.seekforward?.();
    handlers.nexttrack?.();
    expect(h.botoes()).toEqual(["nexttrack", "seekforward"]);
    h.fechar();
    expect(doc.exitPictureInPicture).toHaveBeenCalled();
    expect(tracks[0].stop).toHaveBeenCalled();
    expect(handlers.nexttrack).toBeNull();
  });

  it("se a janelinha não abre, avisa e deixa tentar de novo", async () => {
    const { doc, video, tracks } = docFalso();
    const original = video.requestPictureInPicture;
    video.requestPictureInPicture = vi.fn(async () => {
      throw new Error("sem gesto");
    });
    const h = await prepararJanela(
      () => {},
      doc as unknown as Document,
      undefined,
    );
    await expect(h.entrar()).rejects.toThrow("sem gesto");
    expect(tracks[0].stop).not.toHaveBeenCalled();
    video.requestPictureInPicture = original;
    await h.entrar();
    expect(h.aberta()).toBe(true);
  });
});

it("lê o ambiente sem quebrar quando falta recurso", async () => {
  const nav = {
    userAgent: "x".repeat(400),
    standalone: true,
  } as unknown as Navigator;
  const win = {
    matchMedia: () => ({ matches: false }),
    screen: { width: 390, height: 844 },
  } as unknown as Window;
  expect(await lerAmbiente(nav, win)).toEqual({
    ua: "x".repeat(300),
    standalone: true,
    telaL: 390,
    telaA: 844,
    livreMB: null,
    wakeLock: false,
  });
  const nav2 = {
    userAgent: "y",
    storage: { estimate: async () => ({ quota: 5e9, usage: 1e9 }) },
    wakeLock: {},
  } as unknown as Navigator;
  expect(await lerAmbiente(nav2, win)).toMatchObject({
    standalone: false,
    livreMB: 4000,
    wakeLock: true,
  });
});

it("checagem ao vivo sem pedir permissão", () => {
  const Rec = {
    isTypeSupported: (t: string) => t === "video/mp4",
  } as unknown as typeof MediaRecorder;
  expect(
    aoVivo(
      { mediaDevices: { getUserMedia: () => {} } } as unknown as Navigator,
      Rec,
      { pictureInPictureEnabled: true } as unknown as Document,
    ),
  ).toEqual({
    camera: true,
    gravador: true,
    janela: true,
    armazenamento: false,
  });
  expect(
    aoVivo({} as Navigator, undefined, {} as Document, {} as HTMLVideoElement),
  ).toEqual({
    camera: false,
    gravador: false,
    janela: false,
    armazenamento: false,
  });
});

it("checagem ao vivo vê o armazenamento do aparelho", () => {
  const nav = {
    mediaDevices: { getUserMedia: () => {} },
    storage: { getDirectory: () => {} },
  } as unknown as Navigator;
  expect(
    aoVivo(nav, undefined, {} as Document, {} as HTMLVideoElement)
      .armazenamento,
  ).toBe(true);
});
