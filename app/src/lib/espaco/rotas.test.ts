// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/espaco/[acao]/route";
import { tratarEspaco, type DepsEspaco } from "./rotas";

const ORIGEM = "https://creatorstaffy.com.br";
const B = "33333333-3333-4333-8333-333333333333";
const pedido = (acao: string, corpo: unknown) =>
  new Request(`${ORIGEM}/api/espaco/${acao}`, {
    method: "POST",
    headers: { origin: ORIGEM, "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
const BRUTO = {
  id: B,
  sessaoId: "s",
  produto: "Saia",
  nome: "IMG_1.MOV",
  tamanho: 2000,
  criadoEm: "2026-12-01T10:00:00Z",
};

function montar(papel = "dona") {
  const deps: DepsEspaco = {
    usuario: async () => ({ id: "u" }),
    creatorAtual: async () => ({ id: "c", papel }),
    usado: vi.fn(async () => 9_000),
    limiteBytes: 10_000,
    liberaveis: vi.fn(async () => [BRUTO]),
    liberar: vi.fn(async () => 2000),
    log: { info: vi.fn(), error: vi.fn() },
  };
  return deps;
}

describe("rotas do espaço", () => {
  it("listar devolve uso, limite e os brutos liberáveis", async () => {
    const d = montar("operador");
    const r = await tratarEspaco("listar", pedido("listar", {}), d);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      usadoBytes: 9_000,
      limiteBytes: 10_000,
      brutos: [BRUTO],
    });
    expect(d.liberaveis).toHaveBeenCalledWith("c");
  });

  it("só a dona libera", async () => {
    const op = montar("operador");
    expect(
      (await tratarEspaco("liberar", pedido("liberar", { ids: [B] }), op))
        .status,
    ).toBe(403);
    expect(op.liberar).not.toHaveBeenCalled();
    const d = montar();
    const r = await tratarEspaco("liberar", pedido("liberar", { ids: [B] }), d);
    expect(await r.json()).toEqual({ bytes: 2000 });
    expect(d.liberar).toHaveBeenCalledWith([B]);
  });

  it("lista vazia ou id inválido é 400; bruto não liberável é 409", async () => {
    expect(
      (await tratarEspaco("liberar", pedido("liberar", { ids: [] }), montar()))
        .status,
    ).toBe(400);
    expect(
      (
        await tratarEspaco(
          "liberar",
          pedido("liberar", { ids: ["x"] }),
          montar(),
        )
      ).status,
    ).toBe(400);
    const d = montar();
    d.liberar = vi.fn(async () => {
      throw Object.assign(new Error("x"), { code: "23514" });
    });
    expect(
      (await tratarEspaco("liberar", pedido("liberar", { ids: [B] }), d))
        .status,
    ).toBe(409);
  });

  it("ação desconhecida é 404", async () => {
    expect(
      (
        await POST(pedido("apagar", {}), {
          params: Promise.resolve({ acao: "apagar" }),
        })
      ).status,
    ).toBe(404);
  });
});
