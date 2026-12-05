// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { R2 } from "@/lib/r2/cliente";
import {
  tratarMedia,
  visivelNaMidia,
  type DepsMedia,
  type ItemMedia,
} from "./rota";

const V = "44444444-4444-4444-8444-444444444444";
const req = (q = "") =>
  new Request(`https://creatorstaffy.com.br/api/media/video/${V}${q}`);

function montar(
  opcoes: { usuario?: boolean; item?: Partial<ItemMedia> | null } = {},
) {
  const item: ItemMedia | null =
    opcoes.item === null
      ? null
      : {
          chave: "c/a/final/s/v.mp4",
          nome: "Vestido azul.mp4",
          papel: "dona",
          baixadoEm: null,
          ...opcoes.item,
        };
  const r2 = {
    assinarLeitura: vi.fn(
      async (_c: string, o?: { baixarComo?: string }) =>
        `https://r2/ler${o?.baixarComo ? "?baixar" : ""}`,
    ),
  } as unknown as R2 & {
    assinarLeitura: ReturnType<typeof vi.fn>;
  };
  const deps: DepsMedia = {
    usuario: async () => (opcoes.usuario === false ? null : { id: "u" }),
    ler: vi.fn(async () => item),
    marcarBaixado: vi.fn(async () => {}),
    r2,
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
  return { deps, r2 };
}

describe("tratarMedia", () => {
  it("redireciona para o link temporário, sem cache", async () => {
    const { deps, r2 } = montar();
    const r = await tratarMedia(req(), "video", V, deps);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("https://r2/ler");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r2.assinarLeitura).toHaveBeenCalledWith(
      "c/a/final/s/v.mp4",
      undefined,
    );
    expect(deps.marcarBaixado).not.toHaveBeenCalled();
  });

  it("sem login, de outra creator (RLS devolve nada), tipo ou id inválido → 404", async () => {
    expect(
      (await tratarMedia(req(), "video", V, montar({ usuario: false }).deps))
        .status,
    ).toBe(404);
    expect(
      (await tratarMedia(req(), "video", V, montar({ item: null }).deps))
        .status,
    ).toBe(404);
    const { deps } = montar();
    expect((await tratarMedia(req(), "figurinha", V, deps)).status).toBe(404);
    expect((await tratarMedia(req(), "video", "../x", deps)).status).toBe(404);
    expect(deps.ler).not.toHaveBeenCalled();
  });

  it("foto do produto (09) passa pelo mesmo caminho; de outra creator → 404", async () => {
    const { deps, r2 } = montar({
      item: { chave: "c/a/produtos/p/f.jpg", nome: "foto.jpg" },
    });
    expect((await tratarMedia(req(), "foto", V, deps)).status).toBe(302);
    expect(deps.ler).toHaveBeenCalledWith("foto", V);
    expect(r2.assinarLeitura).toHaveBeenCalledWith(
      "c/a/produtos/p/f.jpg",
      undefined,
    );
    expect(
      (await tratarMedia(req(), "foto", V, montar({ item: null }).deps)).status,
    ).toBe(404);
  });

  it("arquivo já apagado → 410", async () => {
    const r = await tratarMedia(
      req(),
      "video",
      V,
      montar({ item: { chave: null } }).deps,
    );
    expect(r.status).toBe(410);
    expect(await r.json()).toEqual({ erro: "apagado" });
  });

  it("dona baixando o vídeo pela primeira vez → nome no download e marca baixado", async () => {
    const { deps, r2 } = montar();
    const r = await tratarMedia(req("?baixar=1"), "video", V, deps);
    expect(r.headers.get("location")).toBe("https://r2/ler?baixar");
    expect(r2.assinarLeitura).toHaveBeenCalledWith("c/a/final/s/v.mp4", {
      baixarComo: `attachment; filename="Vestido azul.mp4"; filename*=UTF-8''Vestido%20azul.mp4`,
    });
    expect(deps.marcarBaixado).toHaveBeenCalledWith(V);
  });

  it("operador, capa ou vídeo já baixado não marcam baixado", async () => {
    for (const [tipo, item] of [
      ["video", { papel: "operador" }],
      ["capa", {}],
      ["video", { baixadoEm: "2026-12-01T00:00:00Z" }],
    ] as const) {
      const { deps } = montar({ item });
      expect((await tratarMedia(req("?baixar=1"), tipo, V, deps)).status).toBe(
        302,
      );
      expect(deps.marcarBaixado).not.toHaveBeenCalled();
    }
  });

  it("falha ao marcar baixado não impede o download", async () => {
    const { deps } = montar();
    vi.mocked(deps.marcarBaixado).mockRejectedValueOnce(new Error("x"));
    expect((await tratarMedia(req("?baixar=1"), "video", V, deps)).status).toBe(
      302,
    );
    expect(deps.log.error).toHaveBeenCalled();
  });
});

describe("visivelNaMidia", () => {
  it("itens ativos e na lixeira aparecem; os que só sumiram (reimportação) não", () => {
    expect(visivelNaMidia({ deleted_at: null, na_lixeira_em: null })).toBe(
      true,
    );
    expect(
      visivelNaMidia({
        deleted_at: "2026-12-01T00:00:00Z",
        na_lixeira_em: "2026-12-01T00:00:00Z",
      }),
    ).toBe(true);
    expect(
      visivelNaMidia({
        deleted_at: "2026-12-01T00:00:00Z",
        na_lixeira_em: null,
      }),
    ).toBe(false);
  });
});
