import { describe, expect, it } from "vitest";
import type { ResumoSessao } from "./etapas";
import { situacaoAmostra } from "./amostras";
import { contarAmostras, contarFiltros, montarLista, type ProdutoBase } from "./lista";

const p = (x: Partial<ProdutoBase> = {}): ProdutoBase => ({
  id: "p1",
  nome: "Regata",
  nicho: "Moda",
  dados: {},
  criadoEm: "2026-12-01T10:00:00Z",
  teste: false,
  ...x,
});
const s = (x: Partial<ResumoSessao> = {}): ResumoSessao => ({
  id: "s1",
  produtoId: "p1",
  status: "validado",
  criadaEm: "2026-12-03T12:00:00Z",
  teste: false,
  naLixeira: false,
  tipo: "normal",
  andando: false,
  total: 30,
  pendentes: 0,
  aprovados: 28,
  postados: 25,
  ganchos: 16,
  ganchosFeitos: 16,
  ...x,
});

describe("montarLista", () => {
  it("produto recém-criado com tenho e sem roteiro → Sem curadoria", () => {
    const [x] = montarLista(
      [p()],
      [{ produtoId: "p1", status: "tenho" }],
      new Set(),
      [],
      {},
    );
    expect(x).toMatchObject({
      etapa: "sem_curadoria",
      selo: "Sem curadoria",
      resumo: "tenho o produto",
      fotoUrl: null,
    });
  });
  it("com roteiro e sem sessão → Para gravar · curadoria pronta", () => {
    const [x] = montarLista(
      [p()],
      [{ produtoId: "p1", status: "tenho" }],
      new Set(["p1"]),
      [],
      {},
    );
    expect(x).toMatchObject({
      etapa: "para_gravar",
      selo: "Para gravar",
      resumo: "curadoria pronta",
    });
  });
  it("finalizado mostra o que falta postar; foto enviada vence a capa", () => {
    const [x] = montarLista(
      [p({ dados: { fotos: [{ id: "f1", chave: "k" }] } })],
      [],
      new Set(["p1"]),
      [s()],
      { p1: "v9" },
    );
    expect(x.selo).toBe("Finalizado · faltam postar 3");
    expect(x.resumo).toBe("03/12 · 30 · 28 aprov. · 25 post. · faltam 3");
    expect(x.fotoUrl).toBe("/api/media/foto/f1");
  });
  it("para revisar mostra a contagem; sem foto usa a capa", () => {
    const [x] = montarLista(
      [p()],
      [],
      new Set(["p1"]),
      [s({ status: "validando", pendentes: 30, aprovados: 0, postados: 0 })],
      { p1: "v9" },
    );
    expect(x.selo).toBe("Para revisar · 30");
    expect(x.fotoUrl).toBe("/api/media/capa/v9");
  });
  it("fica de fora: sem tenho e sem sessão, só sessão de teste, produto de teste", () => {
    const xs = montarLista(
      [p({ id: "a" }), p({ id: "b" }), p({ id: "c", teste: true })],
      [{ produtoId: "c", status: "tenho" }],
      new Set(),
      [s({ produtoId: "b", teste: true })],
      {},
    );
    expect(xs).toEqual([]);
  });
  it("ordem: atividade mais recente primeiro; contagem dos filtros", () => {
    const xs = montarLista(
      [
        p({ id: "a", nome: "A", criadoEm: "2026-11-01T00:00:00Z" }),
        p({ id: "b", nome: "B", criadoEm: "2026-12-04T00:00:00Z" }),
      ],
      [{ produtoId: "b", status: "tenho" }],
      new Set(),
      [s({ produtoId: "a" })],
      {},
    );
    expect(xs.map((x) => x.id)).toEqual(["b", "a"]);
    expect(contarFiltros(xs)).toEqual({
      todos: 2,
      sem_curadoria: 1,
      para_gravar: 0,
      em_edicao: 0,
      para_revisar: 0,
      finalizados: 1,
    });
  });
  it("apelido vence o nome", () => {
    expect(
      montarLista(
        [p({ dados: { apelido: "Regatinha" } })],
        [{ produtoId: "p1", status: "tenho" }],
        new Set(),
        [],
        {},
      )[0].nome,
    ).toBe("Regatinha");
  });
});

describe("amostras na lista (16)", () => {
  const aguardando = situacaoAmostra({ produtoId: "p1", controle: "aguardando", recebidoEm: null, prazoDias: 14 }, [], "2026-12-18");
  it("produto aguardando sem sessão aparece, com a situação", () => {
    const xs = montarLista([p()], [{ produtoId: "p1", status: "pedi" }], new Set(), [], {}, { p1: aguardando });
    expect(xs).toHaveLength(1);
    expect(xs[0].amostra).toMatchObject({ estado: "aguardando", rotulo: "ainda não recebi" });
  });
  it("sem situação = antigo", () => {
    const [x] = montarLista([p()], [{ produtoId: "p1", status: "tenho" }], new Set(), [], {});
    expect(x.amostra?.estado).toBe("antigo");
  });
  it("contagem do filtro Amostras: vencidos e contando", () => {
    const hoje = "2026-12-18";
    const base = { produtoId: "x", controle: "prazo" as const, prazoDias: 14 };
    const xs = [
      situacaoAmostra({ ...base, recebidoEm: "2026-12-01" }, [], hoje),
      situacaoAmostra({ ...base, recebidoEm: "2026-12-10" }, [], hoje),
      situacaoAmostra({ ...base, recebidoEm: "2026-12-10" }, [{ id: "e", tipo: "video", feitoEm: "2026-12-11", origem: "manual" }], hoje),
      aguardando,
      situacaoAmostra(null, [], hoje),
    ].map((amostra, i) => ({ ...montarLista([p({ id: `p${i}` })], [{ produtoId: `p${i}`, status: "tenho" }], new Set(), [], {})[0], amostra }));
    expect(contarAmostras(xs)).toBe(2);
  });
});
