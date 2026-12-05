import {
  escolherFormato,
  FORMATOS,
  idDoAparelho,
  jeitosDeGravar,
  restricoesDaCamera,
  resumo,
  rotuloDoAparelho,
} from "./capacidades";
import type { Resultado } from "./tipos";

const UA_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const UA_IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1";
const UA_IPAD =
  "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const UA_ANDROID =
  "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const UA_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";
const UA_MAC_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const RES_OK: Resultado = {
  versao: 1,
  camera: { estado: "ok", largura: 1920, altura: 1080, qps: 60 },
  gravacao: {
    estado: "ok",
    formato: "video/mp4",
    largura: 1080,
    altura: 1920,
    duracaoS: 10,
    bytes: 15_000_000,
    mbps: 12,
  },
  janela: {
    estado: "ok",
    abriu: true,
    abertaAoVoltar: true,
    foraS: 20,
    botoes: ["seekforward"],
    resposta: "ficou",
    numero: "sim",
  },
  ambiente: {
    ua: UA_IPHONE,
    standalone: false,
    telaL: 390,
    telaA: 844,
    livreMB: 20000,
    wakeLock: true,
  },
};
const RES_NEGADO: Resultado = {
  ...RES_OK,
  camera: { estado: "negado" },
  gravacao: { estado: "nao_suportado" },
  janela: {
    ...RES_OK.janela,
    resposta: "nem_apareceu",
    numero: null,
    abriu: false,
  },
};

it("prefere MP4 com H.264 e cai para o que o aparelho aceitar", () => {
  expect(FORMATOS[0]).toBe("video/mp4;codecs=avc1.640028,mp4a.40.2");
  expect(escolherFormato((t) => t === "video/mp4")).toBe("video/mp4");
  expect(escolherFormato((t) => t.startsWith("video/webm"))).toBe(
    "video/webm;codecs=h264,opus",
  );
  expect(escolherFormato(() => false)).toBeNull();
});

it("pede a câmera frontal no máximo, sem exigir nada", () => {
  expect(restricoesDaCamera()).toMatchObject({
    audio: true,
    video: {
      facingMode: "user",
      width: { ideal: 3840 },
      height: { ideal: 2160 },
      frameRate: { ideal: 60 },
    },
  });
  expect(JSON.stringify(restricoesDaCamera())).not.toMatch(/"(min|exact)"/);
});

it("dá um nome legível ao aparelho", () => {
  expect(rotuloDoAparelho(UA_IPHONE, false)).toBe("iPhone · iOS 18.2 · Safari");
  expect(rotuloDoAparelho(UA_IPHONE, true)).toBe(
    "iPhone · iOS 18.2 · app instalado",
  );
  expect(rotuloDoAparelho(UA_IPHONE_CHROME, false)).toBe(
    "iPhone · iOS 17.5 · Chrome",
  );
  expect(rotuloDoAparelho(UA_IPAD, false)).toBe("iPad · iOS 18.1 · Safari");
  expect(rotuloDoAparelho(UA_ANDROID, false)).toBe("Android 15 · Chrome");
  expect(rotuloDoAparelho(UA_MAC, false)).toBe("Mac · Safari");
  expect(rotuloDoAparelho(UA_MAC_CHROME, false)).toBe("Mac · Chrome");
  expect(rotuloDoAparelho("x".repeat(5000), false)).toBe("Aparelho");
});

it("guarda um identificador do aparelho e não quebra sem armazenamento", () => {
  const guardado = new Map<string, string>([["cs-aparelho", "abc"]]);
  const fake = (m: Map<string, string>) => ({
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  });
  expect(idDoAparelho(fake(guardado), () => "novo")).toBe("abc");
  const vazio = new Map<string, string>();
  expect(idDoAparelho(fake(vazio), () => "novo")).toBe("novo");
  expect(vazio.get("cs-aparelho")).toBe("novo");
  const lanca = {
    getItem: () => {
      throw new Error("privado");
    },
    setItem: () => {
      throw new Error("privado");
    },
  };
  expect(idDoAparelho(lanca, () => "novo")).toBe("novo");
  expect(idDoAparelho(null, () => "novo")).toBe("novo");
});

it("resume o resultado em selos", () => {
  expect(resumo(RES_OK)).toEqual([
    "câmera 1080p60",
    "grava MP4",
    "janela ficou",
    "número continuou",
  ]);
  expect(resumo(RES_NEGADO)).toEqual([
    "câmera negada",
    "não grava",
    "janela nem apareceu",
  ]);
  expect(
    resumo({
      ...RES_OK,
      camera: { estado: "ok", largura: 1280, altura: 720, qps: 29.97 },
      gravacao: { estado: "ok", formato: "video/webm" },
      janela: { ...RES_OK.janela, resposta: "sumiu", numero: "parou" },
    }),
  ).toEqual(["câmera 720p30", "grava WEBM", "janela sumiu", "número parou"]);
});

it("decide os jeitos de gravar", () => {
  const tudo = {
    camera: true,
    gravador: true,
    janela: true,
    armazenamento: true,
  };
  expect(jeitosDeGravar(tudo, null)).toEqual([
    { jeito: 1 },
    { jeito: 2, aviso: "nao_testado" },
    { jeito: 3 },
  ]);
  expect(jeitosDeGravar(tudo, RES_OK)).toEqual([
    { jeito: 1 },
    { jeito: 2 },
    { jeito: 3 },
  ]);
  expect(
    jeitosDeGravar(tudo, {
      ...RES_OK,
      janela: { ...RES_OK.janela, resposta: "sumiu" },
    }),
  ).toEqual([{ jeito: 1 }, { jeito: 3 }]);
  expect(
    jeitosDeGravar(tudo, {
      ...RES_OK,
      janela: { ...RES_OK.janela, resposta: "nem_apareceu" },
    }),
  ).toEqual([{ jeito: 1 }, { jeito: 3 }]);
  expect(
    jeitosDeGravar(
      { camera: true, gravador: false, janela: false, armazenamento: true },
      RES_OK,
    ),
  ).toEqual([{ jeito: 3 }]);
  expect(
    jeitosDeGravar(
      { camera: false, gravador: false, janela: false, armazenamento: true },
      RES_OK,
    ),
  ).toEqual([{ jeito: 3 }]);
});

it("iOS novo: a versão vem do Safari (o sistema no user agent ficou congelado em 18.7)", () => {
  const UA_IOS27 =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0.1 Mobile/15E148 Safari/604.1";
  expect(rotuloDoAparelho(UA_IOS27, false)).toBe("iPhone · iOS 27.0 · Safari");
  const UA_APP =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
  expect(rotuloDoAparelho(UA_APP, true)).toBe(
    "iPhone · iOS 18.7 · app instalado",
  );
});

it("sem armazenamento no aparelho, a câmera no app não aparece", () => {
  expect(
    jeitosDeGravar(
      { camera: true, gravador: true, janela: false, armazenamento: false },
      null,
    ),
  ).toEqual([{ jeito: 3 }]);
});
