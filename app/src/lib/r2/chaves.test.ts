import { describe, expect, it } from "vitest";
import { chaveBruto, chaveCapa, chaveFinal, nomeDeDownload } from "./chaves";

const C = "11111111-1111-4111-8111-111111111111";
const S = "22222222-2222-4222-8222-222222222222";
const B = "33333333-3333-4333-8333-333333333333";

describe("chaves no bucket", () => {
  it("monta as chaves por creator e sessão", () => {
    expect(chaveBruto(C, S, B, "IMG_0001.mov")).toBe(
      `c/${C}/raw/${S}/${B}.mov`,
    );
    expect(chaveFinal(C, S, B)).toBe(`c/${C}/final/${S}/${B}.mp4`);
    expect(chaveCapa(C, S, B)).toBe(`c/${C}/capas/${S}/${B}.jpg`);
  });

  it("aceita extensão maiúscula e grava minúscula", () => {
    expect(chaveBruto(C, S, B, "Bruto 1.MOV")).toBe(`c/${C}/raw/${S}/${B}.mov`);
    expect(chaveBruto(C, S, B, "x.Mp4")).toBe(`c/${C}/raw/${S}/${B}.mp4`);
  });

  it("recusa ids inválidos e extensões fora da lista", () => {
    expect(() => chaveBruto("../x", S, B, "a.mov")).toThrow();
    expect(() => chaveFinal(C, "abc", B)).toThrow();
    expect(() => chaveCapa(C, S, `${B}/..`)).toThrow();
    expect(() => chaveBruto(C, S, B, "a.avi")).toThrow();
    expect(() => chaveBruto(C, S, B, "semextensao")).toThrow();
    expect(() => chaveBruto(C, S, B, "a.mov/../b.mov.avi")).toThrow();
  });
});

describe("chaveFotoProduto (09)", () => {
  it("c/<creator>/produtos/<produto>/<foto>.jpg, só com uuids", async () => {
    const { chaveFotoProduto } = await import("./chaves");
    const a = "11111111-1111-4111-8111-111111111111";
    const b = "22222222-2222-4222-8222-222222222222";
    const c = "33333333-3333-4333-8333-333333333333";
    expect(chaveFotoProduto(a, b, c)).toBe(`c/${a}/produtos/${b}/${c}.jpg`);
    expect(() => chaveFotoProduto(a, "../x", c)).toThrow();
  });
});

describe("nomeDeDownload", () => {
  it("gera filename ASCII sem aspas e filename* em UTF-8", () => {
    const v = nomeDeDownload('Vestido "azul" 01.mp4');
    expect(v).toBe(
      `attachment; filename="Vestido _azul_ 01.mp4"; filename*=UTF-8''Vestido%20%22azul%22%2001.mp4`,
    );
  });

  it("troca acentos no ASCII e codifica no filename*", () => {
    const v = nomeDeDownload("Saia rosê; ção.mp4");
    expect(v).toContain('filename="Saia rose_ cao.mp4"');
    expect(v).toContain(
      "filename*=UTF-8''Saia%20ros%C3%AA%3B%20%C3%A7%C3%A3o.mp4",
    );
  });

  it("nome vazio vira video.mp4; tira quebras de linha", () => {
    expect(nomeDeDownload("")).toContain('filename="video.mp4"');
    expect(nomeDeDownload("a\r\nb.mp4")).not.toMatch(/[\r\n]/);
  });
});
