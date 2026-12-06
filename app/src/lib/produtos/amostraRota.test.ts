// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { tratarAmostra, type DepsAmostra } from "./amostraRota";

const ORIGEM = "https://creatorstaffy.com.br";
const C = "11111111-1111-4111-8111-111111111111";
const P = "66666666-6666-4666-8666-666666666666";
const E = "77777777-7777-4777-8777-777777777777";
const pedido = (corpo: unknown) =>
  new Request(`${ORIGEM}/api/produtos/amostra`, { method: "POST", headers: { origin: ORIGEM, "content-type": "application/json" }, body: JSON.stringify(corpo) });

function deps(o: { papel?: string; produto?: boolean } = {}): DepsAmostra {
  return {
    usuario: async () => ({ id: "u" }),
    creatorAtual: async () => ({ id: C, papel: (o.papel ?? "dona") as "dona" }),
    produto: vi.fn(async (id: string) => (id === P && o.produto !== false ? { id: P } : null)),
    definir: vi.fn(async () => {}),
    entregar: vi.fn(async () => {}),
    desfazer: vi.fn(async () => true),
    hoje: () => "2026-12-18",
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
}

describe("POST /api/produtos/amostra", () => {
  it("definir prazo chama a função com a data", async () => {
    const d = deps();
    const r = await tratarAmostra(pedido({ acao: "definir", produtoId: P, controle: "prazo", recebidoEm: "2026-12-06" }), d);
    expect(r.status).toBe(200);
    expect(d.definir).toHaveBeenCalledWith(P, "prazo", "2026-12-06");
  });
  it("definir aguardando ou antigo vai sem data", async () => {
    const d = deps();
    await tratarAmostra(pedido({ acao: "definir", produtoId: P, controle: "antigo", recebidoEm: "2026-12-06" }), d);
    expect(d.definir).toHaveBeenCalledWith(P, "antigo", null);
  });
  it("rota recusa recebidoEm no futuro", async () => {
    const d = deps();
    const r = await tratarAmostra(pedido({ acao: "definir", produtoId: P, controle: "prazo", recebidoEm: "2026-12-19" }), d);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ erro: "data_invalida" });
    expect(d.definir).not.toHaveBeenCalled();
  });
  it("prazo sem data é recusado", async () => {
    const r = await tratarAmostra(pedido({ acao: "definir", produtoId: P, controle: "prazo" }), deps());
    expect(r.status).toBe(400);
  });
  it("entregar grava tipo e data", async () => {
    const d = deps();
    const r = await tratarAmostra(pedido({ acao: "entregar", produtoId: P, tipo: "live", feitoEm: "2026-12-18" }), d);
    expect(r.status).toBe(200);
    expect(d.entregar).toHaveBeenCalledWith(C, P, "live", "2026-12-18");
  });
  it("entrega no futuro é recusada", async () => {
    const r = await tratarAmostra(pedido({ acao: "entregar", produtoId: P, tipo: "video", feitoEm: "2026-12-25" }), deps());
    expect(r.status).toBe(400);
  });
  it("desfazer marca deleted_at", async () => {
    const d = deps();
    const r = await tratarAmostra(pedido({ acao: "desfazer", entregaId: E }), d);
    expect(r.status).toBe(200);
    expect(d.desfazer).toHaveBeenCalledWith(E);
  });
  it("desfazer o que não existe = 404", async () => {
    const d = deps();
    d.desfazer = vi.fn(async () => false);
    expect((await tratarAmostra(pedido({ acao: "desfazer", entregaId: E }), d)).status).toBe(404);
  });
  it("sem escrita = 403", async () => {
    const r = await tratarAmostra(pedido({ acao: "entregar", produtoId: P, tipo: "video", feitoEm: "2026-12-18" }), deps({ papel: "mentora" }));
    expect(r.status).toBe(403);
  });
  it("produto que não existe = 404", async () => {
    const r = await tratarAmostra(pedido({ acao: "entregar", produtoId: P, tipo: "video", feitoEm: "2026-12-18" }), deps({ produto: false }));
    expect(r.status).toBe(404);
  });
  it("corpo inválido = 400", async () => {
    expect((await tratarAmostra(pedido({ acao: "definir", produtoId: "x", controle: "prazo" }), deps())).status).toBe(400);
    expect((await tratarAmostra(pedido({ acao: "entregar", produtoId: P, tipo: "story", feitoEm: "2026-12-18" }), deps())).status).toBe(400);
  });
});
