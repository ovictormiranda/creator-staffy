import { describe, expect, it } from "vitest";
import { minutosEstimados, NIVEIS, rotuloNivel, textoTempo } from "./niveis";

describe("níveis da edição (08c)", () => {
  it("copy fixa dos dois níveis", () => {
    expect(NIVEIS.pro).toEqual({
      nome: "Edição PRO",
      texto:
        "Cortes e montagem automáticos, com uma revisão da IA antes de montar.",
    });
    expect(NIVEIS.pro_max).toEqual({
      nome: "Edição PRO MAX",
      texto:
        "A IA edita trecho a trecho, como um editor, e confere cada vídeo.",
    });
    expect(rotuloNivel("pro")).toBe("PRO");
    expect(rotuloNivel("pro_max")).toBe("PRO MAX");
  });
  it("tempo estimado pelo tamanho do bruto", () => {
    expect(minutosEstimados("pro", 457)).toBe(17);
    expect(minutosEstimados("pro_max", 457)).toBe(61);
    expect(minutosEstimados("pro_max", 60)).toBe(40);
    expect(minutosEstimados("pro", 60)).toBe(10);
    expect(minutosEstimados("pro", null)).toBe(30);
    expect(minutosEstimados("pro_max", null)).toBe(60);
  });
  it("texto do tempo", () => {
    expect(textoTempo(17)).toBe("Pronta em ~17 min");
    expect(textoTempo(61)).toBe("Pronta em ~1 h");
    expect(textoTempo(82)).toBe("Pronta em ~1 h 20 min");
    expect(textoTempo(120)).toBe("Pronta em ~2 h");
  });
});
