// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { tratarPonto, type DepsPonto } from "./rotas";

const ORIGEM = "https://creatorstaffy.com.br";
const S = "77777777-7777-4777-8777-777777777771";
const pedido = (corpo: unknown) => new Request(`${ORIGEM}/api/trabalho/ponto`, { method: "POST", headers: { origin: ORIGEM, "content-type": "application/json" }, body: JSON.stringify(corpo) });
const deps = (logado = true): DepsPonto => ({ usuario: async () => (logado ? { id: "u" } : null), bater: vi.fn(async () => true), log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } });

describe("POST /api/trabalho/ponto (23)", () => {
  it("bate o ponto da etapa", async () => {
    const d = deps();
    const r = await tratarPonto(pedido({ sessaoId: S, etapa: "revisao" }), d);
    expect(r.status).toBe(200);
    expect(d.bater).toHaveBeenCalledWith(S, "revisao");
  });
  it("etapa fora da lista → 400; sem login → 401", async () => {
    expect((await tratarPonto(pedido({ sessaoId: S, etapa: "edicao" }), deps())).status).toBe(400);
    expect((await tratarPonto(pedido({ sessaoId: S, etapa: "curadoria" }), deps(false))).status).toBe(401);
  });
});
