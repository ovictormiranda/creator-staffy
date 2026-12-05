import { beforeEach, describe, expect, it } from "vitest";
import { ESCALAS, guardarTamanho, lerTamanho, TAMANHO_PADRAO } from "./tamanho";

describe("tamanho do texto da gravação (10)", () => {
  beforeEach(() => localStorage.clear());
  it("seis tamanhos, padrão o segundo (1×)", () => {
    expect([...ESCALAS]).toEqual([0.9, 1, 1.15, 1.3, 1.5, 1.75]);
    expect(ESCALAS[TAMANHO_PADRAO]).toBe(1);
  });
  it("lê o guardado; estragado ou fora da lista cai no padrão", () => {
    guardarTamanho(3);
    expect(lerTamanho()).toBe(3);
    for (const v of ["9", "x", "", "-1", "2.5"]) {
      localStorage.setItem("cs-bloco-tam", v);
      expect(lerTamanho()).toBe(1);
    }
  });
});
