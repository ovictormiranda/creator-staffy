// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { tratarLixeira, type DepsLixeira } from "./rotas";

const ORIGEM = "https://creatorstaffy.com.br";
const ID = "66666666-6666-4666-8666-666666666666";
const pedido = (corpo: unknown) =>
  new Request(`${ORIGEM}/api/lixeira`, { method: "POST", headers: { origin: ORIGEM, "content-type": "application/json" }, body: JSON.stringify(corpo) });
const montar = (o: Partial<DepsLixeira> = {}, papel: "dona" | "mentora" = "dona"): DepsLixeira => ({
  usuario: async () => ({ id: "u" }),
  creatorAtual: async () => ({ id: "c", papel }),
  excluir: vi.fn(async () => "ok" as const),
  restaurar: vi.fn(async () => "ok" as const),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  ...o,
});

describe("rota da lixeira (20)", () => {
  it("excluir e restaurar produto e sessão", async () => {
    const d = montar();
    expect((await tratarLixeira(pedido({ acao: "excluir", tipo: "produto", id: ID }), d)).status).toBe(200);
    expect(d.excluir).toHaveBeenCalledWith("produto", ID);
    expect((await tratarLixeira(pedido({ acao: "restaurar", tipo: "sessao", id: ID }), d)).status).toBe(200);
    expect(d.restaurar).toHaveBeenCalledWith("sessao", ID);
  });
  it("mentora → 403 sem chamar o banco", async () => {
    const d = montar({}, "mentora");
    expect((await tratarLixeira(pedido({ acao: "excluir", tipo: "produto", id: ID }), d)).status).toBe(403);
    expect(d.excluir).not.toHaveBeenCalled();
  });
  it("edição andando → 409 edicao_andando", async () => {
    const r = await tratarLixeira(pedido({ acao: "excluir", tipo: "sessao", id: ID }), montar({ excluir: vi.fn(async () => "andando" as const) }));
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erro: "edicao_andando" });
  });
  it("restaurar sessão de produto na lixeira → 409; nada a restaurar → 404", async () => {
    const a = await tratarLixeira(pedido({ acao: "restaurar", tipo: "sessao", id: ID }), montar({ restaurar: vi.fn(async () => "produto_na_lixeira" as const) }));
    expect(a.status).toBe(409);
    expect(await a.json()).toEqual({ erro: "produto_na_lixeira" });
    expect((await tratarLixeira(pedido({ acao: "restaurar", tipo: "produto", id: ID }), montar({ restaurar: vi.fn(async () => "nada" as const) }))).status).toBe(404);
  });
  it("corpo inválido → 400; sem login → 401", async () => {
    expect((await tratarLixeira(pedido({ acao: "apagar", tipo: "produto", id: ID }), montar())).status).toBe(400);
    expect((await tratarLixeira(pedido({ acao: "excluir", tipo: "produto", id: ID }), montar({ usuario: async () => null }))).status).toBe(401);
  });
});
