// @vitest-environment node
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { json, lerPedidoJson } from "./pedido";

const URL_ = "https://creatorstaffy.com.br/api/x";
const esquema = z.object({ a: z.number() });
const pedido = (corpo: string, cab: Record<string, string> = {}) =>
  new Request(URL_, {
    method: "POST",
    headers: {
      origin: "https://creatorstaffy.com.br",
      "content-type": "application/json",
      ...cab,
    },
    body: corpo,
  });

describe("lerPedidoJson", () => {
  it("aceita o pedido do próprio site em JSON válido", async () => {
    expect(await lerPedidoJson(pedido('{"a":1}'), esquema)).toEqual({
      ok: true,
      dados: { a: 1 },
    });
  });

  it("origem ausente ou de outro site → 403", async () => {
    for (const origin of ["https://outro.com", ""]) {
      const r = await lerPedidoJson(pedido('{"a":1}', { origin }), esquema);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.resposta.status).toBe(403);
        expect(await r.resposta.json()).toEqual({ erro: "origem" });
      }
    }
  });

  it("sem JSON → 415", async () => {
    const r = await lerPedidoJson(
      pedido("a=1", { "content-type": "application/x-www-form-urlencoded" }),
      esquema,
    );
    expect(!r.ok && r.resposta.status).toBe(415);
  });

  it("JSON quebrado ou fora do esquema → 400", async () => {
    for (const corpo of ["{", '{"a":"x"}']) {
      const r = await lerPedidoJson(pedido(corpo), esquema);
      expect(!r.ok && r.resposta.status).toBe(400);
      if (!r.ok)
        expect(await r.resposta.json()).toEqual({ erro: "dados_invalidos" });
    }
  });

  it("json() monta a resposta com status", async () => {
    const r = json(201, { x: 1 });
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ x: 1 });
  });
});
