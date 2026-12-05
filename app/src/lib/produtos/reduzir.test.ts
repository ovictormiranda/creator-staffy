import { describe, expect, it, vi } from "vitest";
import { medidasReduzidas, reduzirImagem } from "./reduzir";

describe("reduzir foto (09)", () => {
  it("lado maior em 1600 mantendo a proporção; pequena fica como está", () => {
    expect(medidasReduzidas(4032, 3024)).toEqual({
      largura: 1600,
      altura: 1200,
    });
    expect(medidasReduzidas(3024, 4032)).toEqual({
      largura: 1200,
      altura: 1600,
    });
    expect(medidasReduzidas(800, 600)).toEqual({ largura: 800, altura: 600 });
  });
  it("desenha nas medidas novas e devolve JPEG 0,85", async () => {
    const desenhar = vi.fn(async () => new Blob(["j"], { type: "image/jpeg" }));
    const b = await reduzirImagem(new File(["x"], "a.heic"), 1600, {
      abrir: async () => ({ largura: 4000, altura: 2000, imagem: "img" }),
      desenhar,
    });
    expect(b.type).toBe("image/jpeg");
    expect(desenhar).toHaveBeenCalledWith("img", 1600, 800, 0.85);
  });
});
