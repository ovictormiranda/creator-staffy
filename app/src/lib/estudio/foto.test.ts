// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { tratarFoto, type DepsFoto } from "./foto";

const O = "https://creatorstaffy.com.br";
const P = "66666666-6666-4666-8666-666666666666";
const V = "77777777-7777-4777-8777-777777777777";
const req = (c: unknown) =>
  new Request(`${O}/api/produtos/foto`, {
    method: "POST",
    headers: { origin: O, "content-type": "application/json" },
    body: JSON.stringify(c),
  });
const deps = (o: { papel?: string; valido?: boolean } = {}): DepsFoto => ({
  usuario: async () => ({ id: "u" }),
  creatorAtual: async () => ({ id: "c", papel: (o.papel ?? "dona") as "dona" }),
  capaDoProduto: vi.fn(async () => o.valido ?? true),
  salvar: vi.fn(async () => {}),
});

describe("tratarFoto", () => {
  it("salva a capa escolhida quando ela é de um vídeo do produto", async () => {
    const d = deps();
    expect(
      (await tratarFoto(req({ produtoId: P, videoId: V }), d)).status,
    ).toBe(200);
    expect(d.salvar).toHaveBeenCalledWith("c", P, V);
  });
  it("vídeo de outro produto → 404; mentora → 403; ids inválidos → 400", async () => {
    expect(
      (
        await tratarFoto(
          req({ produtoId: P, videoId: V }),
          deps({ valido: false }),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await tratarFoto(
          req({ produtoId: P, videoId: V }),
          deps({ papel: "mentora" }),
        )
      ).status,
    ).toBe(403);
    expect(
      (await tratarFoto(req({ produtoId: "x", videoId: V }), deps())).status,
    ).toBe(400);
  });
});
