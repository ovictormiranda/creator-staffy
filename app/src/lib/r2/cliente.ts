// Cliente mínimo da API S3 do Cloudflare R2: envio em partes, leitura por link temporário e apagar.
// Assina com aws4fetch (sem SDK). Os links pré-assinados não carregam o segredo, só a assinatura.
import { AwsClient } from "aws4fetch";

export interface Parte {
  n: number;
  etag: string;
  bytes: number;
}

export interface R2 {
  criarEnvio(chave: string, tipo: string): Promise<string>;
  assinarParte(chave: string, uploadId: string, n: number): Promise<string>;
  /** null quando o envio não existe mais no R2 (cancelado pela regra de 7 dias ou já concluído). */
  listarPartes(chave: string, uploadId: string): Promise<Parte[] | null>;
  concluir(
    chave: string,
    uploadId: string,
    partes: { n: number; etag: string }[],
  ): Promise<void>;
  cancelar(chave: string, uploadId: string): Promise<void>;
  tamanho(chave: string): Promise<number | null>;
  apagar(chave: string): Promise<void>;
  /** 09: objeto pequeno de uma vez (fotos do produto). */
  guardar(
    chave: string,
    corpo: Uint8Array<ArrayBuffer>,
    tipo: string,
  ): Promise<void>;
  assinarLeitura(
    chave: string,
    opcoes?: { baixarComo?: string },
  ): Promise<string>;
  /** Todos os objetos sob o prefixo ("" = o bucket inteiro), seguindo a paginação. */
  listarTamanhos(prefixo: string): Promise<{ chave: string; bytes: number }[]>;
}

export interface ConfigR2 {
  contaId: string;
  chaveId: string;
  segredo: string;
  bucket: string;
}

export class ErroR2 extends Error {
  override name = "ErroR2";
  constructor(
    readonly metodo: string,
    readonly status: number,
  ) {
    super(`R2 ${metodo} ${status}`);
  }
}

export const VALIDADE_PARTE_S = 900;
export const VALIDADE_LEITURA_S = 3600;

const desescapar = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
const escapar = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const campo = (xml: string, nome: string) => {
  const m = new RegExp(`<${nome}>([\\s\\S]*?)</${nome}>`).exec(xml);
  return m ? desescapar(m[1]) : null;
};

export function criarR2(cfg: ConfigR2, buscar: typeof fetch = fetch): R2 {
  const aws = new AwsClient({
    accessKeyId: cfg.chaveId,
    secretAccessKey: cfg.segredo,
    service: "s3",
    region: "auto",
  });
  const base = `https://${cfg.contaId}.r2.cloudflarestorage.com/${encodeURIComponent(cfg.bucket)}`;

  function url(chave: string, params: Record<string, string> = {}): URL {
    const u = new URL(
      `${base}/${chave.split("/").map(encodeURIComponent).join("/")}`,
    );
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    return u;
  }

  async function pedir(
    metodo: string,
    u: URL,
    opcoes: {
      corpo?: string | Uint8Array<ArrayBuffer>;
      cabecalhos?: Record<string, string>;
      aceitar404?: boolean;
    } = {},
  ) {
    const req = await aws.sign(u.toString(), {
      method: metodo,
      body: opcoes.corpo,
      headers: opcoes.cabecalhos,
    });
    const resp = await buscar(req);
    if (resp.status === 404 && opcoes.aceitar404) return resp;
    if (!resp.ok) throw new ErroR2(metodo, resp.status);
    return resp;
  }

  async function preAssinar(
    metodo: string,
    u: URL,
    validade: number,
  ): Promise<string> {
    u.searchParams.set("X-Amz-Expires", String(validade));
    const req = await aws.sign(u.toString(), {
      method: metodo,
      aws: { signQuery: true },
    });
    return req.url;
  }

  return {
    async criarEnvio(chave, tipo) {
      const resp = await pedir("POST", url(chave, { uploads: "" }), {
        cabecalhos: { "content-type": tipo },
      });
      const id = campo(await resp.text(), "UploadId");
      if (!id) throw new Error("R2 sem UploadId");
      return id;
    },

    assinarParte(chave, uploadId, n) {
      return preAssinar(
        "PUT",
        url(chave, { partNumber: String(n), uploadId }),
        VALIDADE_PARTE_S,
      );
    },

    async listarPartes(chave, uploadId) {
      const partes: Parte[] = [];
      let marcador = "";
      for (;;) {
        const params: Record<string, string> = { uploadId };
        if (marcador) params["part-number-marker"] = marcador;
        const resp = await pedir("GET", url(chave, params), {
          aceitar404: true,
        });
        if (resp.status === 404) return null;
        const xml = await resp.text();
        for (const m of xml.matchAll(/<Part>([\s\S]*?)<\/Part>/g)) {
          partes.push({
            n: Number(campo(m[1], "PartNumber")),
            etag: campo(m[1], "ETag") ?? "",
            bytes: Number(campo(m[1], "Size")),
          });
        }
        if (campo(xml, "IsTruncated") !== "true") return partes;
        const proximo = campo(xml, "NextPartNumberMarker");
        if (!proximo || proximo === marcador) return partes;
        marcador = proximo;
      }
    },

    async concluir(chave, uploadId, partes) {
      const corpo =
        "<CompleteMultipartUpload>" +
        [...partes]
          .sort((a, b) => a.n - b.n)
          .map(
            (p) =>
              `<Part><PartNumber>${p.n}</PartNumber><ETag>${escapar(p.etag)}</ETag></Part>`,
          )
          .join("") +
        "</CompleteMultipartUpload>";
      const resp = await pedir("POST", url(chave, { uploadId }), {
        corpo,
        cabecalhos: { "content-type": "application/xml" },
      });
      if ((await resp.text()).includes("<Error>"))
        throw new Error("R2 concluir recusado");
    },

    async cancelar(chave, uploadId) {
      await pedir("DELETE", url(chave, { uploadId }), { aceitar404: true });
    },

    async tamanho(chave) {
      const resp = await pedir("HEAD", url(chave), { aceitar404: true });
      if (resp.status === 404) return null;
      return Number(resp.headers.get("content-length"));
    },

    async apagar(chave) {
      await pedir("DELETE", url(chave), { aceitar404: true });
    },

    async guardar(chave, corpo, tipo) {
      await pedir("PUT", url(chave), {
        corpo,
        cabecalhos: { "content-type": tipo },
      });
    },

    assinarLeitura(chave, opcoes = {}) {
      const params: Record<string, string> = opcoes.baixarComo
        ? { "response-content-disposition": opcoes.baixarComo }
        : {};
      return preAssinar("GET", url(chave, params), VALIDADE_LEITURA_S);
    },

    async listarTamanhos(prefixo) {
      const itens: { chave: string; bytes: number }[] = [];
      let token = "";
      for (;;) {
        const u = new URL(base);
        u.searchParams.set("list-type", "2");
        u.searchParams.set("prefix", prefixo);
        if (token) u.searchParams.set("continuation-token", token);
        const xml = await (await pedir("GET", u)).text();
        for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
          itens.push({
            chave: campo(m[1], "Key") ?? "",
            bytes: Number(campo(m[1], "Size")),
          });
        }
        if (campo(xml, "IsTruncated") !== "true") return itens;
        const proximo = campo(xml, "NextContinuationToken");
        if (!proximo || proximo === token) return itens;
        token = proximo;
      }
    },
  };
}
