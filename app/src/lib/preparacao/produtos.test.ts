import { describe, expect, it } from "vitest";

describe("nichos (09)", () => {
  it("seis nichos e tamanhos só em Moda e Fitness", async () => {
    const { NICHOS, temTamanhos, letraDoNicho } = await import("./produtos");
    expect([...NICHOS]).toEqual([
      "Moda",
      "Beleza",
      "Fitness",
      "Casa",
      "Livros",
      "Outro",
    ]);
    expect(NICHOS.filter(temTamanhos)).toEqual(["Moda", "Fitness"]);
    expect(letraDoNicho("Beleza")).toBe("B");
    expect(letraDoNicho("Livros")).toBe("M");
  });
});
