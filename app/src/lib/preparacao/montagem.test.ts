// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { curadoriaExemplo, roteiroExemplo } from "./__dourado__/fixtures";
import { parecidos, slugUnico, tratarEditarProduto, tratarMontar, tratarProdutoNovo, type DepsMontagem } from "./montagem";

const ORIGEM = "https://creatorstaffy.com.br";
const C = "11111111-1111-4111-8111-111111111111";
const P = "66666666-6666-4666-8666-666666666666";
const Q = "77777777-7777-4777-8777-777777777777";
const pedido = (rota: string, corpo: unknown) =>
  new Request(`${ORIGEM}/api/${rota}`, { method: "POST", headers: { origin: ORIGEM, "content-type": "application/json" }, body: JSON.stringify(corpo) });

function montar(o: { papel?: string; temRoteiro?: boolean; parecido?: string | null; curadoria?: boolean } = {}) {
  const c = curadoriaExemplo();
  c.templates = Array.from({ length: 16 }, (_, i) => ({ tipo: "T", texto: `{O} ${i}`, nichos: "M" }));
  if (o.curadoria === false) {
    c.templates = [];
    c.ctax = [];
  }
  const deps: DepsMontagem = {
    usuario: async () => ({ id: "u" }),
    creatorAtual: async () => ({ id: C, papel: (o.papel ?? "dona") as "dona" }),
    produto: vi.fn(async (id: string) => (id === P ? { id: P, nome: "Blusa", nicho: "Moda", parecidoId: o.parecido === undefined ? Q : o.parecido } : null)),
    roteiroAtual: vi.fn(async (id: string) => (id === Q || (id === P && o.temRoteiro) ? roteiroExemplo() : null)),
    curadoria: vi.fn(async () => c),
    gravarRoteiro: vi.fn(async () => {}),
    roteiroAnterior: vi.fn(async (produtoId: string, id: string) => (produtoId === P && id === R ? roteiroExemplo() : null)),
    slugs: vi.fn(async () => new Set(["blusa-canelada"])),
    criarProduto: vi.fn(async () => "novo-id"),
    editarProduto: vi.fn(async () => {}),
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
  return deps;
}

const R = "99999999-9999-4999-8999-999999999999";
describe("montar roteiro", () => {
  it("24: anterior — copia uma curadoria antiga do mesmo produto como a atual, mesmo já tendo roteiro", async () => {
    const d = montar({ temRoteiro: true });
    const r = await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "anterior", roteiroId: R }), d);
    expect(r.status).toBe(200);
    expect(d.roteiroAnterior).toHaveBeenCalledWith(P, R);
    expect(d.gravarRoteiro).toHaveBeenCalledWith(C, P, "similar", expect.anything());
    expect((await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "anterior", roteiroId: "99999999-9999-4999-8999-999999999990" }), montar({ temRoteiro: true }))).status).toBe(404);
    expect((await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "anterior" }), montar())).status).toBe(400);
  });
  it("parecido: copia o roteiro do produto parecido", async () => {
    const d = montar();
    const r = await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "parecido" }), d);
    expect(r.status).toBe(200);
    expect(d.gravarRoteiro).toHaveBeenCalledWith(C, P, "similar", expect.objectContaining({ nome: "Blusa", origem: "similar" }));
  });
  it("parecido sem produto parecido → 409", async () => {
    expect((await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "parecido" }), montar({ parecido: null }))).status).toBe(409);
  });
  it("banco: monta do nicho", async () => {
    const d = montar();
    expect((await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "banco" }), d)).status).toBe(200);
    expect(d.gravarRoteiro).toHaveBeenCalledWith(C, P, "banco", expect.objectContaining({ origem: "banco" }));
  });
  it("banco sem curadoria → 409 sem_curadoria", async () => {
    const r = await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "banco" }), montar({ curadoria: false }));
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erro: "sem_curadoria" });
  });
  it("já tem roteiro: não grava de novo", async () => {
    const d = montar({ temRoteiro: true });
    expect((await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "banco" }), d)).status).toBe(200);
    expect(d.gravarRoteiro).not.toHaveBeenCalled();
  });
  it("mentora → 403; produto que não aparece → 404", async () => {
    expect((await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "banco" }), montar({ papel: "mentora" }))).status).toBe(403);
    expect((await tratarMontar(pedido("roteiro/montar", { produtoId: Q, de: "banco" }), montar())).status).toBe(404);
  });
});

describe("produto novo", () => {
  it("cria com slug único e guarda o parecido", async () => {
    const d = montar();
    const r = await tratarProdutoNovo(pedido("produtos/novo", { nome: "  Blusa   canelada ", nicho: "Moda", parecidoId: Q, amostra: { controle: "antigo" } }), d);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ id: "novo-id" });
    expect(d.criarProduto).toHaveBeenCalledWith(C, { slug: "blusa-canelada-2", nome: "Blusa canelada", nicho: "Moda", parecidoId: Q, descricao: null, amostra: { controle: "antigo", recebidoEm: null } });
  });
  it("guarda a descrição dela (09), até 1000 letras", async () => {
    const d = montar();
    expect((await tratarProdutoNovo(pedido("produtos/novo", { nome: "Calça pantalona", nicho: "Moda", parecidoId: null, descricao: "  cintura alta  ", amostra: { controle: "antigo" } }), d)).status).toBe(200);
    expect(d.criarProduto).toHaveBeenCalledWith(C, { slug: "calca-pantalona", nome: "Calça pantalona", nicho: "Moda", parecidoId: null, descricao: "cintura alta", amostra: { controle: "antigo", recebidoEm: null } });
    expect((await tratarProdutoNovo(pedido("produtos/novo", { nome: "Calça", nicho: "Moda", descricao: "x".repeat(1001) }), montar())).status).toBe(400);
  });
  it("nome curto ou nicho fora da lista → 400; mentora → 403", async () => {
    expect((await tratarProdutoNovo(pedido("produtos/novo", { nome: "ab", nicho: "Moda" }), montar())).status).toBe(400);
    expect((await tratarProdutoNovo(pedido("produtos/novo", { nome: "Blusa", nicho: "Pets" }), montar())).status).toBe(400);
    expect((await tratarProdutoNovo(pedido("produtos/novo", { nome: "Blusa", nicho: "Moda", amostra: { controle: "antigo" } }), montar({ papel: "mentora" }))).status).toBe(403);
  });
});

describe("amostra do produto novo (16)", () => {
  it("produto novo grava a amostra pedida", async () => {
    const d = montar();
    const r = await tratarProdutoNovo(pedido("produtos/novo", { nome: "Conjunto academia", nicho: "Fitness", amostra: { controle: "prazo", recebidoEm: "2026-12-01" } }), d);
    expect(r.status).toBe(200);
    expect(d.criarProduto).toHaveBeenCalledWith(C, expect.objectContaining({ amostra: { controle: "prazo", recebidoEm: "2026-12-01" } }));
  });
  it("aguardando e antigo vão sem data", async () => {
    const d = montar();
    await tratarProdutoNovo(pedido("produtos/novo", { nome: "Conjunto academia", nicho: "Fitness", amostra: { controle: "aguardando", recebidoEm: "2026-12-01" } }), d);
    expect(d.criarProduto).toHaveBeenCalledWith(C, expect.objectContaining({ amostra: { controle: "aguardando", recebidoEm: null } }));
  });
  it("recebidoEm no futuro ou faltando = 400; sem amostra = 400", async () => {
    const amanha = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    expect((await tratarProdutoNovo(pedido("produtos/novo", { nome: "Conjunto academia", nicho: "Fitness", amostra: { controle: "prazo", recebidoEm: amanha } }), montar())).status).toBe(400);
    expect((await tratarProdutoNovo(pedido("produtos/novo", { nome: "Conjunto academia", nicho: "Fitness", amostra: { controle: "prazo" } }), montar())).status).toBe(400);
    expect((await tratarProdutoNovo(pedido("produtos/novo", { nome: "Conjunto academia", nicho: "Fitness" }), montar())).status).toBe(400);
  });
});

describe("editar produto (09)", () => {
  it("troca nome e nicho do produto que ela vê", async () => {
    const d = montar();
    const r = await tratarEditarProduto(pedido("produtos/editar", { produtoId: P, nome: " Regata  nova ", nicho: "Fitness" }), d);
    expect(r.status).toBe(200);
    expect(d.editarProduto).toHaveBeenCalledWith(C, P, { nome: "Regata nova", nicho: "Fitness" });
  });
  it("produto de fora → 404; mentora → 403; nicho fora da lista → 400", async () => {
    expect((await tratarEditarProduto(pedido("produtos/editar", { produtoId: Q, nome: "Regata", nicho: "Moda" }), montar())).status).toBe(404);
    expect((await tratarEditarProduto(pedido("produtos/editar", { produtoId: P, nome: "Regata", nicho: "Moda" }), montar({ papel: "mentora" }))).status).toBe(403);
    expect((await tratarEditarProduto(pedido("produtos/editar", { produtoId: P, nome: "Regata", nicho: "Pets" }), montar())).status).toBe(400);
  });
});

describe("parecidos e slug", () => {
  it("ordena pelo nome mais parecido", () => {
    const c = [
      { id: "1", nome: "Calça jeans", nicho: "Moda", temRoteiro: true },
      { id: "2", nome: "Vestido canelado longo", nicho: "Moda", temRoteiro: true },
      { id: "3", nome: "Blusa básica", nicho: "Moda", temRoteiro: false },
    ];
    const r = parecidos("Vestido midi canelado", c);
    expect(r.map((x) => x.id)).toEqual(["2", "3", "1"]);
    expect(r[0].parecido).toBe(true);
    expect(r[1].parecido).toBe(false);
  });
  it("slug sem acento e com sufixo quando repete", () => {
    expect(slugUnico("Calça Jeans Média", new Set())).toBe("calca-jeans-media");
    expect(slugUnico("Calça Jeans Média", new Set(["calca-jeans-media", "calca-jeans-media-2"]))).toBe("calca-jeans-media-3");
  });
});

describe("cores e formato do produto (28)", () => {
  it("roupa guarda cores limpas e o formato da primeira curadoria", async () => {
    const d = montar();
    const r = await tratarProdutoNovo(pedido("produtos/novo", { nome: "Saia midi", nicho: "Moda", cores: [" preto", "Preto", "verde"], formato: { formato: "tres_formas", coresModo: "parte" }, amostra: { controle: "antigo" } }), d);
    expect(r.status).toBe(200);
    expect(vi.mocked(d.criarProduto).mock.calls[0][1]).toMatchObject({ cores: ["preto", "verde"], formatoInicial: { formato: "tres_formas", coresModo: "parte" } });
  });
  it("fora de roupa as cores somem; formato de roupa → 400", async () => {
    const d = montar();
    await tratarProdutoNovo(pedido("produtos/novo", { nome: "Batom matte", nicho: "Beleza", cores: ["nude"], amostra: { controle: "antigo" } }), d);
    expect(vi.mocked(d.criarProduto).mock.calls[0][1]).not.toHaveProperty("cores");
    const r = await tratarProdutoNovo(pedido("produtos/novo", { nome: "Batom matte", nicho: "Beleza", formato: { formato: "provador", coresModo: "nao" }, amostra: { controle: "antigo" } }), montar());
    expect(await r.json()).toEqual({ erro: "formato_invalido" });
  });
  it("editar troca as cores (roupa) sem mexer no resto", async () => {
    const d = montar();
    await tratarEditarProduto(pedido("produtos/editar", { produtoId: P, nome: "Regata", nicho: "Fitness", cores: ["preta", "preta"] }), d);
    expect(d.editarProduto).toHaveBeenCalledWith(C, P, { nome: "Regata", nicho: "Fitness", cores: ["preta"] });
    const b = montar();
    await tratarEditarProduto(pedido("produtos/editar", { produtoId: P, nome: "Sérum", nicho: "Beleza", cores: ["x"] }), b);
    expect(b.editarProduto).toHaveBeenCalledWith(C, P, { nome: "Sérum", nicho: "Beleza", cores: [] });
  });
});

describe("parecido não leva formato nem cores de outro produto (28)", () => {
  it("parecido limpa; anterior mantém", async () => {
    const d = montar();
    const comFormato = { ...roteiroExemplo(), formato_roteiro: "provador", cores_modo: "todos", cores_roteiro: ["azul"] };
    vi.mocked(d.roteiroAtual).mockImplementation(async (id: string) => (id === Q ? comFormato : null));
    await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "parecido" }), d);
    const c = vi.mocked(d.gravarRoteiro).mock.calls[0][3] as Record<string, unknown>;
    expect(c).not.toHaveProperty("formato_roteiro");
    expect(c).not.toHaveProperty("cores_roteiro");
    const a = montar({ temRoteiro: true });
    vi.mocked(a.roteiroAnterior).mockImplementation(async () => comFormato);
    await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "anterior", roteiroId: R }), a);
    expect(vi.mocked(a.gravarRoteiro).mock.calls[0][3]).toMatchObject({ formato_roteiro: "provador", cores_roteiro: ["azul"] });
  });
});

describe("curadoria anterior sem duplicar (29)", () => {
  it("a cópia guarda de onde veio; a lista mostra só as originais", async () => {
    const d = montar({ temRoteiro: true });
    await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "anterior", roteiroId: R }), d);
    expect(vi.mocked(d.gravarRoteiro).mock.calls[0][3]).toMatchObject({ copia_de: R });
    const { anterioresSemCopias } = await import("./roteiro");
    expect(anterioresSemCopias([{ id: "a", dia: "2026-12-10", copia: "b" }, { id: "b", dia: "2026-11-20", copia: null }])).toEqual([{ id: "b", dia: "2026-11-20" }]);
  });
});

describe("parecido não herda copia_de (29, revisão)", () => {
  it("a primeira curadoria do produto novo não fica marcada como cópia", async () => {
    const d = montar();
    vi.mocked(d.roteiroAtual).mockImplementation(async (id: string) => (id === Q ? { ...roteiroExemplo(), copia_de: "velho" } : null));
    await tratarMontar(pedido("roteiro/montar", { produtoId: P, de: "parecido" }), d);
    expect(vi.mocked(d.gravarRoteiro).mock.calls[0][3]).not.toHaveProperty("copia_de");
  });
});
