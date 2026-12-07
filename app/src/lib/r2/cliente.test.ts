// @vitest-environment node
import { describe, expect, it } from "vitest";
import { criarR2 } from "./cliente";

const CFG = { contaId: "conta", chaveId: "AKID", segredo: "segredo", bucket: "creatorstaffy-staging" };
const BASE = "https://conta.r2.cloudflarestorage.com/creatorstaffy-staging";

function falso(respostas: (req: Request) => Response) {
  const pedidos: { metodo: string; url: URL; corpo: string; cabecalhos: Headers }[] = [];
  const buscar = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const req = entrada instanceof Request ? entrada : new Request(entrada, init);
    pedidos.push({ metodo: req.method, url: new URL(req.url), corpo: req.body ? await req.clone().text() : "", cabecalhos: req.headers });
    return respostas(req);
  }) as typeof fetch;
  return { r2: criarR2(CFG, buscar), pedidos };
}

describe("cliente do R2", () => {
  it("criarEnvio faz POST ?uploads assinado e devolve o UploadId", async () => {
    const { r2, pedidos } = falso(() => new Response("<InitiateMultipartUploadResult><UploadId>up-123</UploadId></InitiateMultipartUploadResult>"));
    expect(await r2.criarEnvio("c/a/raw/s/b.mov", "video/quicktime")).toBe("up-123");
    expect(pedidos[0].metodo).toBe("POST");
    expect(`${pedidos[0].url.origin}${pedidos[0].url.pathname}`).toBe(`${BASE}/c/a/raw/s/b.mov`);
    expect(pedidos[0].url.searchParams.has("uploads")).toBe(true);
    expect(pedidos[0].cabecalhos.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 Credential=AKID\/\d{8}\/auto\/s3\/aws4_request/);
    expect(pedidos[0].cabecalhos.get("content-type")).toBe("video/quicktime");
  });

  it("guardar faz PUT do corpo com o tipo (09: fotos do produto)", async () => {
    const { r2, pedidos } = falso(() => new Response(""));
    await r2.guardar("c/a/produtos/p/f.jpg", new TextEncoder().encode("jpeg!") as Uint8Array<ArrayBuffer>, "image/jpeg");
    expect(pedidos[0].metodo).toBe("PUT");
    expect(`${pedidos[0].url.origin}${pedidos[0].url.pathname}`).toBe(`${BASE}/c/a/produtos/p/f.jpg`);
    expect(pedidos[0].corpo).toBe("jpeg!");
    expect(pedidos[0].cabecalhos.get("content-type")).toBe("image/jpeg");
    const ruim = falso(() => new Response("", { status: 500 }));
    await expect(ruim.r2.guardar("k", new Uint8Array([1]), "image/jpeg")).rejects.toThrow();
  });

  it("guardar manda o corpo com tamanho conhecido (sem tamanho o R2 responde 411)", async () => {
    let enviado: unknown = null;
    const buscar = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
      enviado = entrada instanceof Request ? entrada.body : init?.body;
      return new Response("");
    }) as typeof fetch;
    const corpo = new TextEncoder().encode("jpeg!") as Uint8Array<ArrayBuffer>;
    await criarR2(CFG, buscar).guardar("c/a/produtos/p/f.jpg", corpo, "image/jpeg");
    expect(enviado).toBeInstanceOf(Uint8Array);
    expect((enviado as Uint8Array).byteLength).toBe(5);
  });

  it("assinarParte devolve URL pré-assinada por 900 s, sem chamar a rede", async () => {
    const { r2, pedidos } = falso(() => new Response(""));
    const url = new URL(await r2.assinarParte("c/a/raw/s/b.mov", "up/1", 3));
    expect(pedidos).toHaveLength(0);
    expect(url.searchParams.get("partNumber")).toBe("3");
    expect(url.searchParams.get("uploadId")).toBe("up/1");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("900");
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
    expect(url.searchParams.get("X-Amz-Credential")).not.toContain("segredo");
  });

  it("listarPartes lê as partes e segue a paginação", async () => {
    const { r2, pedidos } = falso((req) => {
      const marcador = new URL(req.url).searchParams.get("part-number-marker");
      return new Response(
        marcador === "2"
          ? `<ListPartsResult><IsTruncated>false</IsTruncated><Part><PartNumber>3</PartNumber><ETag>"c"</ETag><Size>5</Size></Part></ListPartsResult>`
          : `<ListPartsResult><IsTruncated>true</IsTruncated><NextPartNumberMarker>2</NextPartNumberMarker>` +
              `<Part><PartNumber>1</PartNumber><LastModified>x</LastModified><ETag>&quot;a&quot;</ETag><Size>10</Size></Part>` +
              `<Part><PartNumber>2</PartNumber><ETag>"b"</ETag><Size>10</Size></Part></ListPartsResult>`,
      );
    });
    expect(await r2.listarPartes("k.mov", "up")).toEqual([
      { n: 1, etag: '"a"', bytes: 10 },
      { n: 2, etag: '"b"', bytes: 10 },
      { n: 3, etag: '"c"', bytes: 5 },
    ]);
    expect(pedidos).toHaveLength(2);
    expect(pedidos[0].url.searchParams.get("uploadId")).toBe("up");
  });

  it("listarPartes devolve null quando o envio não existe mais (cancelado ou já concluído)", async () => {
    const { r2 } = falso(() => new Response("<Error><Code>NoSuchUpload</Code></Error>", { status: 404 }));
    expect(await r2.listarPartes("k.mov", "up")).toBeNull();
  });

  it("concluir de um envio que não existe mais lança ErroR2 com status 404", async () => {
    const { r2 } = falso(() => new Response("<Error><Code>NoSuchUpload</Code></Error>", { status: 404 }));
    await expect(r2.concluir("k.mov", "up", [{ n: 1, etag: '"a"' }])).rejects.toMatchObject({ name: "ErroR2", status: 404 });
  });

  it("concluir manda as partes em ordem no XML", async () => {
    const { r2, pedidos } = falso(() => new Response("<CompleteMultipartUploadResult></CompleteMultipartUploadResult>"));
    await r2.concluir("k.mov", "up", [{ n: 2, etag: '"b"' }, { n: 1, etag: '"a"' }]);
    expect(pedidos[0].metodo).toBe("POST");
    expect(pedidos[0].url.searchParams.get("uploadId")).toBe("up");
    expect(pedidos[0].corpo).toBe(
      `<CompleteMultipartUpload><Part><PartNumber>1</PartNumber><ETag>"a"</ETag></Part><Part><PartNumber>2</PartNumber><ETag>"b"</ETag></Part></CompleteMultipartUpload>`,
    );
  });

  it("concluir falha quando o R2 responde 200 com erro no corpo", async () => {
    const { r2 } = falso(() => new Response("<Error><Code>InvalidPart</Code></Error>"));
    await expect(r2.concluir("k.mov", "up", [{ n: 1, etag: '"a"' }])).rejects.toThrow();
  });

  it("tamanho devolve bytes ou null em 404; apagar e cancelar toleram 404", async () => {
    const { r2, pedidos } = falso((req) =>
      req.url.includes("existe") ? new Response(null, { headers: { "content-length": "1234" } }) : new Response(null, { status: 404 }),
    );
    expect(await r2.tamanho("existe.mp4")).toBe(1234);
    expect(await r2.tamanho("nao.mp4")).toBeNull();
    await r2.apagar("nao.mp4");
    await r2.cancelar("nao.mov", "up");
    expect(pedidos.map((p) => p.metodo)).toEqual(["HEAD", "HEAD", "DELETE", "DELETE"]);
  });

  it("erro de rede vira exceção sem expor o segredo", async () => {
    const { r2 } = falso(() => new Response("x", { status: 500 }));
    await expect(r2.apagar("k.mp4")).rejects.toThrow(/R2 DELETE 500/);
  });

  it("assinarLeitura dura 3600 s e, para baixar, pede o nome no Content-Disposition", async () => {
    const { r2 } = falso(() => new Response(""));
    const ver = new URL(await r2.assinarLeitura("c/a/final/s/v.mp4"));
    expect(ver.searchParams.get("X-Amz-Expires")).toBe("3600");
    expect(ver.searchParams.has("response-content-disposition")).toBe(false);
    const baixar = new URL(await r2.assinarLeitura("c/a/final/s/v.mp4", { baixarComo: 'attachment; filename="a b.mp4"' }));
    expect(baixar.searchParams.get("response-content-disposition")).toBe('attachment; filename="a b.mp4"');
  });

  it("listarTamanhos soma objetos de todas as páginas do prefixo", async () => {
    const { r2, pedidos } = falso((req) => {
      const token = new URL(req.url).searchParams.get("continuation-token");
      return new Response(
        token === "t/2"
          ? `<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>c/b/raw/x.mov</Key><Size>7</Size></Contents></ListBucketResult>`
          : `<ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>t/2</NextContinuationToken>` +
              `<Contents><Key>c/a/raw/1.mov</Key><LastModified>x</LastModified><Size>10</Size></Contents>` +
              `<Contents><Key>c/a/final/&amp;.mp4</Key><Size>5</Size></Contents></ListBucketResult>`,
      );
    });
    expect(await r2.listarTamanhos("c/")).toEqual([
      { chave: "c/a/raw/1.mov", bytes: 10 },
      { chave: "c/a/final/&.mp4", bytes: 5 },
      { chave: "c/b/raw/x.mov", bytes: 7 },
    ]);
    expect(pedidos).toHaveLength(2);
    expect(`${pedidos[0].url.origin}${pedidos[0].url.pathname}`).toBe(BASE);
    expect(pedidos[0].url.searchParams.get("list-type")).toBe("2");
    expect(pedidos[0].url.searchParams.get("prefix")).toBe("c/");
    expect(pedidos[1].url.searchParams.get("continuation-token")).toBe("t/2");
  });
});
