// Regras puras do teste do aparelho (07c0), reaproveitadas pelo 07c2/07c3.
import type { AoVivo, Estado, Jeito, Resultado } from "./tipos";

/** Formatos de gravação, do preferido ao último recurso (MP4/H.264 é o que o pipeline do Mac já recebe). */
/** Estado do passo, em texto para gente. */
export const ESTADO_LEGIVEL: Record<Estado, string> = {
  ok: "ok",
  nao_suportado: "não suportado",
  negado: "negado",
  erro: "erro",
};

export const FORMATOS: readonly string[] = [
  "video/mp4;codecs=avc1.640028,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=h264,opus",
  "video/webm",
];

const CHAVE_ID = "cs-aparelho";

/** Câmera frontal no máximo que o aparelho der: só `ideal`, então ele recua sozinho sem recusar. */
export function restricoesDaCamera(): MediaStreamConstraints {
  return {
    audio: true,
    video: {
      facingMode: "user",
      width: { ideal: 3840 },
      height: { ideal: 2160 },
      frameRate: { ideal: 60 },
    },
  };
}

export function escolherFormato(
  aceita: (tipo: string) => boolean,
): string | null {
  return FORMATOS.find((f) => aceita(f)) ?? null;
}

function navegador(ua: string): string {
  if (/CriOS|Chrome\//.test(ua) && !/Edg\//.test(ua)) return "Chrome";
  if (/FxiOS|Firefox\//.test(ua)) return "Firefox";
  if (/EdgiOS|Edg\//.test(ua)) return "Edge";
  if (/Safari\//.test(ua)) return "Safari";
  return "navegador";
}

export function rotuloDoAparelho(ua: string, standalone: boolean): string {
  const nav = standalone ? "app instalado" : navegador(ua);
  const ios = /(iPhone|iPad|iPod)[^)]*?OS (\d+)_(\d+)/.exec(ua);
  // o Safari novo congela o sistema em 18_7 no user agent; a versão real vem de Version/ (que acompanha o iOS)
  const safari = /Version\/(\d+)(?:\.(\d+))?/.exec(ua);
  let r: string;
  if (ios && safari && Number(safari[1]) > Number(ios[2]))
    r = `${ios[1]} · iOS ${safari[1]}.${safari[2] ?? "0"} · ${nav}`;
  else if (ios) r = `${ios[1]} · iOS ${ios[2]}.${ios[3]} · ${nav}`;
  else if (/Android (\d+(?:\.\d+)?)/.test(ua))
    r = `Android ${/Android (\d+(?:\.\d+)?)/.exec(ua)![1]} · ${nav}`;
  else if (/Macintosh/.test(ua)) r = `Mac · ${nav}`;
  else if (/Windows/.test(ua)) r = `Windows · ${nav}`;
  else return "Aparelho";
  return r.slice(0, 120);
}

/** Identificador aleatório guardado no aparelho; sem armazenamento, vale só para esta vez. */
export function idDoAparelho(
  armazem: Pick<Storage, "getItem" | "setItem"> | null,
  novo: () => string,
): string {
  try {
    const atual = armazem?.getItem(CHAVE_ID);
    if (atual) return atual;
  } catch {
    // modo privado antigo: segue com um novo
  }
  const id = novo();
  try {
    armazem?.setItem(CHAVE_ID, id);
  } catch {
    // idem
  }
  return id;
}

const JANELA = {
  ficou: "janela ficou",
  sumiu: "janela sumiu",
  nem_apareceu: "janela nem apareceu",
} as const;
const NUMERO = { sim: "número continuou", parou: "número parou" } as const;

export function resumo(r: Resultado): string[] {
  const s: string[] = [];
  const c = r.camera;
  if (c.estado === "ok" && c.largura && c.altura)
    s.push(
      `câmera ${Math.min(c.largura, c.altura)}p${Math.round(c.qps ?? 30)}`,
    );
  else s.push(c.estado === "negado" ? "câmera negada" : "sem câmera");
  const g = r.gravacao;
  s.push(
    g.estado === "ok" && g.formato
      ? `grava ${g.formato.split(/[/;]/)[1].toUpperCase()}`
      : "não grava",
  );
  if (r.janela.resposta) s.push(JANELA[r.janela.resposta]);
  if (r.janela.numero && r.janela.numero !== "nao_reparei")
    s.push(NUMERO[r.janela.numero]);
  return s;
}

/** Jeito 3 sempre; 1 com câmera e gravador na hora; 2 com janelinha na hora e sem teste que diga que falhou. */
export function jeitosDeGravar(
  aoVivo: AoVivo,
  salvo: Resultado | null,
): Jeito[] {
  const j: Jeito[] = [];
  if (aoVivo.camera && aoVivo.gravador && aoVivo.armazenamento)
    j.push({ jeito: 1 });
  const falhou =
    salvo?.janela.resposta === "sumiu" ||
    salvo?.janela.resposta === "nem_apareceu";
  if (aoVivo.janela && !falhou)
    j.push(
      salvo?.janela.resposta
        ? { jeito: 2 }
        : { jeito: 2, aviso: "nao_testado" },
    );
  j.push({ jeito: 3 });
  return j;
}
