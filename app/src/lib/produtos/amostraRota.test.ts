// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { tratarAmostra, type DepsAmostra } from "./amostraRota";

const ORIGEM = "https://creatorstaffy.com.br";
const C = "11111111-1111-4111-8111-111111111111";
const P = "66666666-6666-4666-8666-666666666666";
const E = "77777777-7777-4777-8777-777777777777";
const A = "88888888-8888-4888-8888-888888888888";
const OUTRA = "99999999-9999-4999-8999-999999999999";
const pedido = (corpo: unknown) =>
  new Request(`${ORIGEM}/api/produtos/amostra`, { method: "POST", headers: { origin: ORIGEM, "content-type": "application/json" }, body: JSON.stringify(corpo) });

function deps(o: { papel?: string; produto?: boolean } = {}): DepsAmostra {
  return {
    usuario: async () => ({ id: "u" }),
    creatorAtual: async () => ({ id: C, papel: (o.papel ?? "dona") as "dona" }),
    produto: vi.fn(async (id: string) => (id === P && o.produto !== false ? { id: P } : null)),
    definir: vi.fn(async () => {}),
    nova: vi.fn(async () => "aa"),
    mudar: vi.fn(async () => true),
    remover: vi.fn(async () => true),
    entregar: vi.fn(async () => "e1"),
    amostraDoProduto: vi.fn(async (amostraId: string, produtoId: string) => amostraId === A && produtoId === P),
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
    expect(d.entregar).toHaveBeenCalledWith(C, P, "live", "2026-12-18", null);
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
  describe("24: várias amostras por produto", () => {
    const A = "88888888-8888-4888-8888-888888888888";
    it("nova amostra (pedi ou recebi) devolve o id", async () => {
      const d = deps();
      const r = await tratarAmostra(pedido({ acao: "nova", produtoId: P, controle: "aguardando" }), d);
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ ok: true, id: "aa" });
      expect(d.nova).toHaveBeenCalledWith(P, "aguardando", null);
      expect((await tratarAmostra(pedido({ acao: "nova", produtoId: P, controle: "antigo" }), deps())).status).toBe(400);
      expect((await tratarAmostra(pedido({ acao: "nova", produtoId: P, controle: "prazo" }), deps())).status).toBe(400);
    });
    it("mudar e remover mexem numa amostra", async () => {
      const d = deps();
      expect((await tratarAmostra(pedido({ acao: "mudar", amostraId: A, controle: "prazo", recebidoEm: "2026-12-10" }), d)).status).toBe(200);
      expect(d.mudar).toHaveBeenCalledWith(A, "prazo", "2026-12-10");
      expect((await tratarAmostra(pedido({ acao: "remover", amostraId: A }), d)).status).toBe(200);
      expect(d.remover).toHaveBeenCalledWith(A);
    });
    it("entregar numa amostra específica", async () => {
      const d = deps();
      await tratarAmostra(pedido({ acao: "entregar", produtoId: P, amostraId: A, tipo: "live", feitoEm: "2026-12-12" }), d);
      expect(d.entregar).toHaveBeenCalledWith(C, P, "live", "2026-12-12", A);
    });
  });
  it("29: entrega devolve o id; amostra de outro produto → 404 sem gravar", async () => {
    const d = deps();
    const r = await tratarAmostra(pedido({ acao: "entregar", produtoId: P, amostraId: A, tipo: "video", feitoEm: "2026-12-18" }), d);
    expect(await r.json()).toEqual({ ok: true, entregaId: "e1" });
    const ruim = deps();
    const r2 = await tratarAmostra(pedido({ acao: "entregar", produtoId: P, amostraId: OUTRA, tipo: "video", feitoEm: "2026-12-18" }), ruim);
    expect(r2.status).toBe(404);
    expect(ruim.entregar).not.toHaveBeenCalled();
  });
});
