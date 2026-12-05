// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/aparelho/[acao]/route";
import { tratarAparelho, type DepsAparelho } from "./rotas";
import type { Resultado } from "./tipos";

const ORIGEM = "https://creatorstaffy.com.br";
const C = "11111111-1111-4111-8111-111111111111";
const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const RES: Resultado = {
  versao: 1,
  camera: {
    estado: "ok",
    largura: 1920,
    altura: 1080,
    qps: 60,
    maxLargura: 3840,
  },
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
    foraS: 21.5,
    botoes: ["seekforward"],
    resposta: "ficou",
    numero: "sim",
  },
  ambiente: {
    ua: UA,
    standalone: true,
    telaL: 390,
    telaA: 844,
    livreMB: null,
    wakeLock: true,
  },
};
const pedido = (corpo: unknown, extra: Record<string, string> = {}) =>
  new Request(`${ORIGEM}/api/aparelho/salvar`, {
    method: "POST",
    headers: { origin: ORIGEM, "content-type": "application/json", ...extra },
    body: JSON.stringify(corpo),
  });

function montar(
  o: { papel?: string; usuario?: boolean; creator?: boolean } = {},
) {
  const deps: DepsAparelho = {
    usuario: async () => (o.usuario === false ? null : { id: "u" }),
    creatorAtual: async () =>
      o.creator === false ? null : { id: C, papel: o.papel ?? "dona" },
    salvar: vi.fn(async () => "t-1"),
    log: { info: vi.fn(), error: vi.fn() },
  };
  return deps;
}

describe("salvar", () => {
  it("salva com o nome do aparelho calculado no servidor", async () => {
    const d = montar();
    const r = await tratarAparelho(
      "salvar",
      pedido({ aparelhoId: "ap-1", resultado: RES }),
      d,
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ id: "t-1" });
    expect(d.salvar).toHaveBeenCalledWith({
      creatorId: C,
      aparelhoId: "ap-1",
      aparelho: "iPhone · iOS 18.2 · app instalado",
      resultado: RES,
    });
  });
  it("a mentora também testa o próprio aparelho", async () => {
    expect(
      (
        await tratarAparelho(
          "salvar",
          pedido({ aparelhoId: "ap-1", resultado: RES }),
          montar({ papel: "mentora" }),
        )
      ).status,
    ).toBe(200);
  });
  it("sem login 401; sem creator 404", async () => {
    expect(
      (
        await tratarAparelho(
          "salvar",
          pedido({ aparelhoId: "a", resultado: RES }),
          montar({ usuario: false }),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await tratarAparelho(
          "salvar",
          pedido({ aparelhoId: "a", resultado: RES }),
          montar({ creator: false }),
        )
      ).status,
    ).toBe(404);
  });
  it("recusa formato estranho", async () => {
    const d = montar();
    const st = async (corpo: unknown) =>
      (await tratarAparelho("salvar", pedido(corpo), d)).status;
    expect(await st({ aparelhoId: "a", resultado: RES, extra: 1 })).toBe(400);
    expect(
      await st({
        aparelhoId: "a",
        resultado: { ...RES, camera: { ...RES.camera, hack: true } },
      }),
    ).toBe(400);
    expect(
      await st({
        aparelhoId: "a",
        resultado: {
          ...RES,
          ambiente: { ...RES.ambiente, ua: "x".repeat(5000) },
        },
      }),
    ).toBe(400);
    expect(
      await st({
        aparelhoId: "a",
        resultado: {
          ...RES,
          janela: { ...RES.janela, botoes: Array(11).fill("play") },
        },
      }),
    ).toBe(400);
    expect(
      await st({
        aparelhoId: "a",
        resultado: { ...RES, gravacao: { ...RES.gravacao, mbps: -1 } },
      }),
    ).toBe(400);
    expect(await st({ aparelhoId: "", resultado: RES })).toBe(400);
    expect(await st({ aparelhoId: "a".repeat(65), resultado: RES })).toBe(400);
    expect(d.salvar).not.toHaveBeenCalled();
  });
  it("falha no banco vira 500 e fica no log", async () => {
    const d = montar();
    d.salvar = vi.fn(async () => {
      throw Object.assign(new Error("x"), { code: "42501" });
    });
    expect(
      (
        await tratarAparelho(
          "salvar",
          pedido({ aparelhoId: "a", resultado: RES }),
          d,
        )
      ).status,
    ).toBe(500);
    expect(d.log.error).toHaveBeenCalledWith({
      evento: "aparelho_erro",
      erro: "42501",
    });
  });
  it("outra origem 403; corpo grande 413", async () => {
    expect(
      (
        await tratarAparelho(
          "salvar",
          pedido(
            { aparelhoId: "a", resultado: RES },
            { origin: "https://mal.com" },
          ),
          montar(),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await tratarAparelho(
          "salvar",
          pedido(
            { aparelhoId: "a", resultado: RES },
            { "content-length": String(17 * 1024) },
          ),
          montar(),
        )
      ).status,
    ).toBe(413);
  });
  it("ação desconhecida na rota é 404", async () => {
    const r = await POST(pedido({}), {
      params: Promise.resolve({ acao: "apagar" }),
    });
    expect(r.status).toBe(404);
  });
});
