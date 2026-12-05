import { describe, expect, it } from "vitest";
import {
  contarEtapas,
  etapaDaSessao,
  etapaDoProduto,
  filtrarSessoes,
  placar,
  resumoDaEtapa,
  ROTULO_ETAPA,
  type ResumoSessao,
} from "./etapas";

const s = (x: Partial<ResumoSessao> = {}): ResumoSessao => ({
  id: "s1",
  produtoId: "p1",
  status: "preparando",
  criadaEm: "2026-12-01T10:00:00Z",
  teste: false,
  naLixeira: false,
  tipo: "normal",
  andando: false,
  total: 0,
  pendentes: 0,
  aprovados: 0,
  postados: 0,
  ganchos: 0,
  ganchosFeitos: 0,
  ...x,
});

describe("etapaDaSessao", () => {
  it.each([
    [{ status: "preparando" }, "curadoria"],
    [{ status: "pronto" }, "curadoria"],
    [{ status: "gravando" }, "gravacao"],
    [{ status: "bruto" }, "gravacao"],
    [{ status: "gravado", andando: true }, "edicao"],
    [{ status: "gravado" }, "edicao"],
    [{ status: "validando", total: 30, pendentes: 2 }, "revisao"],
    [
      {
        status: "validado",
        total: 30,
        pendentes: 0,
        aprovados: 28,
        postados: 0,
      },
      "finalizado",
    ],
    [
      { status: "validado", total: 5, pendentes: 0, aprovados: 0 },
      "finalizado",
    ],
    [
      { status: "validando", total: 30, pendentes: 30, andando: true },
      "edicao",
    ],
  ] as const)("%o → %s", (x, etapa) => {
    expect(etapaDaSessao(s(x))).toBe(etapa);
  });
});

describe("placar e resumo", () => {
  it("soma e calcula o que falta postar", () => {
    expect(placar([{ total: 30, aprovados: 28, postados: 25 }])).toEqual({
      produzidos: 30,
      aprovados: 28,
      postados: 25,
      faltam: 3,
    });
    expect(
      placar([
        { total: 10, aprovados: 4, postados: 4 },
        { total: 2, aprovados: 2, postados: 0 },
      ]),
    ).toEqual({ produzidos: 12, aprovados: 6, postados: 4, faltam: 2 });
  });
  it("resume cada etapa", () => {
    expect(
      resumoDaEtapa(
        s({ status: "validado", total: 30, aprovados: 28, postados: 25 }),
      ),
    ).toBe("30 · 28 aprov. · 25 post. · faltam 3");
    expect(
      resumoDaEtapa(s({ status: "preparando", ganchos: 16, ganchosFeitos: 4 })),
    ).toBe("4 de 16 ganchos");
    expect(
      resumoDaEtapa(s({ status: "validando", total: 30, pendentes: 30 })),
    ).toBe("30 vídeos · 0 revisados");
    expect(resumoDaEtapa(s({ status: "bruto" }))).toBe("falta enviar o bruto");
    expect(resumoDaEtapa(s({ status: "gravado", andando: true }))).toBe(
      "editando",
    );
    expect(ROTULO_ETAPA.gravacao).toBe("Gravação");
  });
});

describe("etapaDoProduto", () => {
  it("sem sessão depende do roteiro", () => {
    expect(etapaDoProduto({ temRoteiro: false }, [])).toBe("sem_curadoria");
    expect(etapaDoProduto({ temRoteiro: true }, [])).toBe("para_gravar");
  });
  it("usa a sessão mais recente fora de teste e lixeira", () => {
    const velha = s({
      id: "a",
      status: "validado",
      total: 3,
      criadaEm: "2026-11-01T00:00:00Z",
    });
    const nova = s({
      id: "b",
      status: "preparando",
      criadaEm: "2026-12-02T00:00:00Z",
    });
    const teste = s({
      id: "c",
      status: "validando",
      total: 1,
      pendentes: 1,
      teste: true,
      criadaEm: "2026-12-03T00:00:00Z",
    });
    expect(etapaDoProduto({ temRoteiro: true }, [velha, nova, teste])).toBe(
      "para_gravar",
    );
    expect(etapaDoProduto({ temRoteiro: true }, [velha])).toBe("finalizados");
    expect(
      etapaDoProduto({ temRoteiro: true }, [
        s({ status: "validando", total: 2, pendentes: 1 }),
      ]),
    ).toBe("para_revisar");
    expect(
      etapaDoProduto({ temRoteiro: true }, [
        s({ status: "gravado", andando: true }),
      ]),
    ).toBe("em_edicao");
  });
});

describe("filtros e contagem", () => {
  const xs = [
    s({ id: "1", status: "preparando", criadaEm: "2026-12-01T00:00:00Z" }),
    s({
      id: "2",
      status: "validado",
      total: 3,
      criadaEm: "2026-12-03T00:00:00Z",
    }),
    s({ id: "3", status: "bruto", criadaEm: "2026-12-02T00:00:00Z" }),
    s({
      id: "4",
      status: "gravando",
      teste: true,
      criadaEm: "2026-12-04T00:00:00Z",
    }),
    s({ id: "5", status: "gravando", naLixeira: true }),
  ];
  it("andando esconde finalizados, testes e lixeira; mais recente primeiro", () => {
    expect(filtrarSessoes(xs, "andando", false).map((x) => x.id)).toEqual([
      "3",
      "1",
    ]);
    expect(filtrarSessoes(xs, "andando", true).map((x) => x.id)).toEqual([
      "4",
      "3",
      "1",
    ]);
    expect(filtrarSessoes(xs, "finalizado", false).map((x) => x.id)).toEqual([
      "2",
    ]);
    expect(filtrarSessoes(xs, "todos", false).map((x) => x.id)).toEqual([
      "2",
      "3",
      "1",
    ]);
  });
  it("contagem por etapa soma as sessões contáveis", () => {
    const c = contarEtapas(xs);
    expect(c).toEqual({
      curadoria: 1,
      gravacao: 1,
      edicao: 0,
      revisao: 0,
      finalizado: 1,
    });
    expect(Object.values(c).reduce((a, b) => a + b, 0)).toBe(3);
  });
});
