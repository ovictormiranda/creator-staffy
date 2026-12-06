// @vitest-environment node
import { describe, expect, it } from "vitest";
// @ts-expect-error script JS puro, sem tipos
import { classificar } from "../scripts/varredura-ux.js";

type M = Record<string, unknown>;
const botao = (x: M = {}): M => ({ tipo: "botao", seletor: "button", nome: "Salvar", inline: false, oculto: false, largura: 120, altura: 44, scrollWidth: 100, clientWidth: 100, ...x });
const regras = (ms: M[], w = 390) => classificar(ms, w).map((r: { regra: string }) => r.regra);

describe("varredura de UX", () => {
  it("botão com scrollWidth > clientWidth + 1 acusa vaza", () => {
    expect(regras([botao({ scrollWidth: 140, clientWidth: 100 })])).toEqual(["vaza"]);
    expect(regras([botao({ scrollWidth: 101, clientWidth: 100 })])).toEqual([]);
  });
  it("quebra de linha não acusa, scrollWidth maior acusa", () => {
    expect(regras([botao({ altura: 64, scrollWidth: 100, clientWidth: 100 })])).toEqual([]);
  });
  it("página com scrollWidth > largura acusa rola", () => {
    expect(regras([{ tipo: "pagina", seletor: "html", scrollWidth: 420, clientWidth: 390 }])).toEqual(["rola"]);
    expect(regras([{ tipo: "pagina", seletor: "html", scrollWidth: 390, clientWidth: 390 }])).toEqual([]);
  });
  it("contêiner rolável próprio não conta como rolagem da página", () => {
    expect(regras([{ tipo: "texto", seletor: ".produtos-filtros", rolavelProprio: true, scrollWidth: 900, clientWidth: 390 }])).toEqual([]);
  });
  it("botão de 32 px a 390 acusa toque, a 1280 não", () => {
    expect(regras([botao({ altura: 32 })], 390)).toEqual(["toque"]);
    expect(regras([botao({ altura: 32 })], 1280)).toEqual([]);
    expect(regras([botao({ largura: 30, altura: 44 })], 834)).toEqual(["toque"]);
  });
  it("link em linha no texto não acusa toque pequeno", () => {
    expect(regras([{ tipo: "link", seletor: "a", nome: "termos", inline: true, largura: 40, altura: 18, scrollWidth: 40, clientWidth: 40 }])).toEqual([]);
  });
  it("img sem alt acusa; alt vazio (decorativa) não", () => {
    expect(regras([{ tipo: "img", seletor: "img", alt: null }])).toEqual(["sem-alt"]);
    expect(regras([{ tipo: "img", seletor: "img", alt: "" }])).toEqual([]);
  });
  it("ícone com aria-label não é acusado; sem nome acusa", () => {
    expect(regras([botao({ nome: "Ver em grade" })])).toEqual([]);
    expect(regras([botao({ nome: "" })])).toEqual(["sem-nome"]);
  });
  it("oculto não conta", () => {
    expect(regras([botao({ oculto: true, scrollWidth: 300, altura: 10, nome: "" })])).toEqual([]);
  });
  it("texto de selo que vaza acusa", () => {
    expect(regras([{ tipo: "texto", seletor: ".cs-chip", scrollWidth: 120, clientWidth: 80 }])).toEqual(["vaza"]);
  });
});
