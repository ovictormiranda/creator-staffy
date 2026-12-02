import { describe, expect, it } from "vitest";
import { roteiroExemplo } from "./__dourado__/fixtures";
import { normalizarRoteiro } from "./roteiro";

describe("normalizarRoteiro", () => {
  it("aceita o formato do protótipo como está", () => {
    expect(normalizarRoteiro(roteiroExemplo(), { nome: "X", nicho: "Beleza" })).toEqual(roteiroExemplo());
  });
  it("completa o que falta com o produto e listas vazias", () => {
    expect(normalizarRoteiro({ ganchos: [{ texto: "g" }], modulos: [{ texto: "m" }], ctas: ["c"] }, { nome: "Blusa", nicho: "Moda" })).toEqual({
      nome: "Blusa", nicho: "Moda", contexto: [], ganchos: [{ texto: "g" }], ganchos_alt: [], modulos: [{ texto: "m" }], ctas: ["c"], ctas_alt: [],
    });
  });
  it("sem ganchos, módulos ou CTAs não é roteiro", () => {
    expect(normalizarRoteiro({}, { nome: "x", nicho: "Moda" })).toBeNull();
    expect(normalizarRoteiro(null, { nome: "x", nicho: "Moda" })).toBeNull();
    expect(normalizarRoteiro({ ganchos: [], modulos: [], ctas: [] }, { nome: "x", nicho: "Moda" })).toBeNull();
  });
});
