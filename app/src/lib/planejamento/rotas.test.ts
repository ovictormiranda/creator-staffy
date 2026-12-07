// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { tratarPlanejamento, type DepsPlanejamento } from "./rotas";

const ORIGEM = "https://creatorstaffy.com.br";
const A = "66666666-6666-4666-8666-666666666661";
const B = "66666666-6666-4666-8666-666666666662";
const pedido = (corpo: unknown) => new Request(`${ORIGEM}/api/planejamento`, { method: "POST", headers: { origin: ORIGEM, "content-type": "application/json" }, body: JSON.stringify(corpo) });
const montar = (papel: "dona" | "mentora" = "dona"): DepsPlanejamento => ({
  usuario: async () => ({ id: "u" }),
  creatorAtual: async () => ({ id: "c", papel }),
  adicionar: vi.fn(async () => 2),
  remover: vi.fn(async () => true),
  ordenar: vi.fn(async () => {}),
  voltar: vi.fn(async () => {}),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
});

describe("rota do planejamento (21)", () => {
  it("adicionar, remover e ordenar", async () => {
    const d = montar();
    expect((await tratarPlanejamento(pedido({ acao: "adicionar", produtoIds: [A, B] }), d)).status).toBe(200);
    expect(d.adicionar).toHaveBeenCalledWith("c", [A, B]);
    expect((await tratarPlanejamento(pedido({ acao: "remover", itemId: A }), d)).status).toBe(200);
    expect(d.remover).toHaveBeenCalledWith("c", A);
    expect((await tratarPlanejamento(pedido({ acao: "ordenar", itemIds: [B, A] }), d)).status).toBe(200);
    expect(d.ordenar).toHaveBeenCalledWith("c", [B, A]);
    expect((await tratarPlanejamento(pedido({ acao: "voltar", itemId: A, produtoId: B, sessaoId: null }), d)).status).toBe(200);
    expect(d.voltar).toHaveBeenCalledWith("c", { itemId: A, produtoId: B, sessaoId: null });
  });
  it("mentora → 403; lista vazia ou repetida → 400", async () => {
    expect((await tratarPlanejamento(pedido({ acao: "adicionar", produtoIds: [A] }), montar("mentora"))).status).toBe(403);
    expect((await tratarPlanejamento(pedido({ acao: "adicionar", produtoIds: [] }), montar())).status).toBe(400);
    expect((await tratarPlanejamento(pedido({ acao: "ordenar", itemIds: [A, A] }), montar())).status).toBe(400);
    // 24: o mesmo produto pode entrar de novo (outro ciclo), mas não duas vezes no mesmo pedido
    expect((await tratarPlanejamento(pedido({ acao: "adicionar", produtoIds: [A, A] }), montar())).status).toBe(400);
  });
});
