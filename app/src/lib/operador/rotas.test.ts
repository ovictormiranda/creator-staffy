// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { tratarOperador, type DepsOperador } from "./rotas";

const ORIGEM = "https://creatorstaffy.com.br";
const V = "11111111-1111-4111-8111-111111111111";
const J = "22222222-2222-4222-8222-222222222222";
const pedido = (acao: string, corpo: unknown) =>
  new Request(`${ORIGEM}/api/operador/${acao}`, {
    method: "POST",
    headers: { origin: ORIGEM, "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });

function montar(papel = "operador", tentar: "ok" | "tem_videos" = "ok") {
  const deps: DepsOperador = {
    usuario: async () => ({ id: "u" }),
    creatorAtual: async () => ({ id: "c", papel }),
    liberar: vi.fn(async () => {}),
    descartar: vi.fn(async () => {}),
    tentar: vi.fn(async () =>
      tentar === "ok" ? null : ("tem_videos" as const),
    ),
    log: { info: vi.fn() },
  };
  return deps;
}

describe("ações do operador (08b)", () => {
  it("liberar, descartar e tentar de novo", async () => {
    const d = montar();
    expect(
      (await tratarOperador("liberar", pedido("liberar", { videoId: V }), d))
        .status,
    ).toBe(200);
    expect(d.liberar).toHaveBeenCalledWith(V);
    expect(
      (
        await tratarOperador(
          "descartar",
          pedido("descartar", { videoId: V, motivo: " tremido " }),
          d,
        )
      ).status,
    ).toBe(200);
    expect(d.descartar).toHaveBeenCalledWith(V, "tremido");
    expect(
      (await tratarOperador("tentar", pedido("tentar", { jobId: J }), d))
        .status,
    ).toBe(200);
    expect(d.tentar).toHaveBeenCalledWith(J);
  });
  it("dona e mentora → 403", async () => {
    for (const papel of ["dona", "mentora"]) {
      const d = montar(papel);
      expect(
        (await tratarOperador("liberar", pedido("liberar", { videoId: V }), d))
          .status,
      ).toBe(403);
      expect(d.liberar).not.toHaveBeenCalled();
    }
  });
  it("tentar com vídeo dela → 409 tem_videos; corpo inválido → 400", async () => {
    const r = await tratarOperador(
      "tentar",
      pedido("tentar", { jobId: J }),
      montar("operador", "tem_videos"),
    );
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erro: "tem_videos" });
    expect(
      (
        await tratarOperador(
          "liberar",
          pedido("liberar", { videoId: "x" }),
          montar(),
        )
      ).status,
    ).toBe(400);
  });
});
