import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { mundoProtipo } from "./__dourado__/fixtures";
import {
  CORPO,
  MODOS,
  NC,
  NG,
  NM,
  NM_MAX,
  ngDe,
  nTakes,
  nvidDe,
  opcoesNvid,
  plano,
  resumoPlano,
  validarFinal,
} from "./regras";
import type { Sessao } from "./tipos";

const prototipo = createRequire(import.meta.url)("./__dourado__/prototipo.cjs");

function cenario(mexer: (s: Sessao, p: ReturnType<typeof prototipo>) => void) {
  const p = prototipo(mundoProtipo());
  const s = p.novaSessao("p1") as Sessao;
  mexer(s, p);
  return { p, s };
}

const casos: [string, (s: Sessao, p: ReturnType<typeof prototipo>) => void][] =
  [
    ["nova padrão", () => {}],
    ["3 cenários aleatório", (s) => ((s.cen = 3), (s.modo = "aleatorio"))],
    [
      "5 cenários, corpo 34, 34 vídeos",
      (s, p) => (
        (s.cen = 5),
        (s.modo = "troca"),
        (s.corpo = "34"),
        (s.nvid = 34),
        p.ajustaG(s)
      ),
    ],
    [
      "importada sem cen, sem corpo/nvid",
      (s) => {
        delete s.corpo;
        delete s.nvid;
        delete s.cen_req;
        s.cen = null;
      },
    ],
    [
      "2 cenários com 2 ganchos extras",
      (s) => (
        (s.cen = 2),
        (s.modo = "mesmo"),
        (s.gextra = [{ texto: "x" }, { texto: "y" }])
      ),
    ],
  ];

describe("regras do plano (iguais ao protótipo)", () => {
  it("constantes", () => {
    expect([NG, NM, NM_MAX, NC]).toEqual([15, 8, 15, 4]);
    const p = prototipo({});
    expect(CORPO).toEqual(p.CORPO);
    expect(MODOS).toEqual(p.MODOS);
  });

  for (const [nome, mexer] of casos) {
    it(`dourado: ${nome}`, () => {
      const { p, s } = cenario(mexer);
      const copia = structuredClone(s);
      expect(plano(copia)).toEqual(p.plano(s));
      expect(nTakes(copia)).toBe(p.nTakes(s));
      expect(nvidDe(copia)).toBe(p.nvidDe(s));
      expect(ngDe(copia)).toBe(p.ngDe(s));
      expect(copia).toEqual(s);
    });
  }

  it("único devolve as cenas", () => {
    const p = prototipo(mundoProtipo());
    const s = p.novaSessaoUnica("p1", "tryon") as Sessao;
    expect(plano(structuredClone(s))).toEqual(p.plano(s));
  });

  it("opções de quantidade respeitam o máximo do tamanho", () => {
    expect(opcoesNvid({ corpo: "23" } as Sessao)).toEqual([
      20, 24, 30, 34, 40, 44,
    ]);
    expect(opcoesNvid({ corpo: "34" } as Sessao)).toEqual([20, 24, 30, 34]);
    expect(opcoesNvid({} as Sessao)).toEqual([20, 24, 30, 34, 40, 44, 50, 60]);
  });

  it("resumo do plano", () => {
    const { s } = cenario((x) => ((x.cen = 3), (x.modo = "aleatorio")));
    const r = resumoPlano(s);
    expect(r).toEqual({
      videos: 30,
      ganchos: 15,
      takes: nTakes(s),
      minutos: Math.round((nTakes(s) * 20) / 60),
      cenarios: 3,
      modo: "aleatorio",
      corpo: "12",
    });
  });
});

describe("validarFinal", () => {
  it("sem cenário pede o plano", () => {
    const { s } = cenario(() => {});
    expect(validarFinal(s)).toEqual({
      ok: false,
      bloco: "plano",
      mensagem: "Escolha quantos cenários você vai gravar.",
    });
  });
  it("corpo 3 a 4 com 5 módulos de corpo pede 6", () => {
    const { s } = cenario((x) => {
      x.cen = 2;
      x.corpo = "34";
      const ob = x.modulos.findIndex((m) => m.obrig);
      x.mod_sel = [0, 1, 2, 3, 4, ob];
    });
    const v = validarFinal(s);
    expect(v.ok).toBe(false);
    if (!v.ok) {
      expect(v.bloco).toBe("corpo");
      expect(v.mensagem).toBe(
        "Com 3 a 4 módulos, escolha pelo menos 6 módulos de corpo (além do tamanho). Agora: 5.",
      );
    }
  });
  it("menos de 8 módulos no total", () => {
    const { s } = cenario((x) => {
      x.cen = 1;
      x.mod_sel = [0, 1, 2, 3, 4];
    });
    expect(validarFinal(s)).toEqual({
      ok: false,
      bloco: "corpo",
      mensagem: "Escolha pelo menos 8 módulos (tem 5).",
    });
  });
  it("plano completo passa; único passa sempre", () => {
    const { s } = cenario((x) => (x.cen = 3));
    expect(validarFinal(s)).toEqual({ ok: true });
    expect(validarFinal({ ...s, tipo: "unico", cen: null })).toEqual({
      ok: true,
    });
  });
});
