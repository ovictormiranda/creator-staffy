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

import { copiarRoteiro, juntarRoteiroIa, roteiroDoBanco } from "./roteiro";
import { curadoriaExemplo } from "./__dourado__/fixtures";
import type { Curadoria } from "./tipos";

function curadoriaComTemplates(): Curadoria {
  const c = curadoriaExemplo();
  c.templates = Array.from({ length: 20 }, (_, i) => ({ tipo: "T", texto: `Olha {o} número ${i}. {O} é ótimo.`, headline: `h${i}`, acao: "a", ref: "@r", link: "l", nichos: i < 18 ? "MB" : "F" }));
  c.ctax = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"];
  return c;
}

describe("roteiroDoBanco", () => {
  it("troca {o}/{O}, 16 ganchos e o resto nos alternativos; CTAs 6 + resto; tamanhos obrigatório", () => {
    const r = roteiroDoBanco({ nome: "Blusa", nicho: "Moda" }, curadoriaComTemplates(), "essa blusa");
    expect(r.ganchos).toHaveLength(16);
    expect(r.ganchos_alt).toHaveLength(2);
    expect(r.ganchos[0]).toMatchObject({ texto: "Olha essa blusa número 0. Essa blusa é ótimo.", origem: "banco" });
    expect(r.ctas).toEqual(["c1", "c2", "c3", "c4", "c5", "c6"]);
    expect(r.ctas_alt).toEqual(["c7", "c8"]);
    expect(r.modulos.find((m) => m.obrig)?.texto).toMatch(/obrigatório/);
    expect(r.origem).toBe("banco");
  });
  it("sem substantivo usa 'esse achadinho'", () => {
    expect(roteiroDoBanco({ nome: "B", nicho: "Moda" }, curadoriaComTemplates()).ganchos[0].texto).toBe("Olha esse achadinho número 0. Esse achadinho é ótimo.");
  });
});

describe("juntarRoteiroIa", () => {
  const produto = { nome: "Blusa canelada", nicho: "Moda" };
  it("completa com o banco só abaixo de 16, põe os alternativos da IA na frente e devolve curtos vazio", () => {
    const ia = { ganchos: Array.from({ length: 15 }, (_, i) => ({ texto: `g${i}` })), modulos: ["M: \"x\""], ctas: ["c"] };
    const r = juntarRoteiroIa(ia, produto, curadoriaComTemplates(), { ganchosAlt: [{ texto: "alt ia", origem: "ia" }], ctasAlt: ["cta alt"] });
    expect(r.ganchos).toHaveLength(16);
    expect(r.ganchos[15].origem).toBe("banco");
    expect(r.ganchos_alt[0].texto).toBe("alt ia");
    expect(r.ctas_alt).toEqual(["cta alt"]);
    expect(r.curtos).toEqual([]);
    const r16 = juntarRoteiroIa({ ...ia, ganchos: Array.from({ length: 16 }, (_, i) => ({ texto: `g${i}` })) }, produto, curadoriaComTemplates());
    expect(r16.ganchos.every((g) => g.origem === "ia")).toBe(true);
  });
  it("3 ganchos válidos completam até 16 com o banco; itens sem texto saem", () => {
    const r = juntarRoteiroIa(
      { nome: "Blusa", substantivo: "essa blusa", contexto: ["dica"], ganchos: [{ tipo: "A", texto: "g1" }, { texto: "g2" }, { texto: "g3" }, { headline: "sem texto" }], modulos: ["Tecido: \"x\""], ctas: ["cta ia"] },
      produto,
      curadoriaComTemplates(),
    );
    expect(r.ganchos).toHaveLength(16);
    expect(r.ganchos.slice(0, 3).map((g) => g.texto)).toEqual(["g1", "g2", "g3"]);
    expect(r.ganchos[0]).toMatchObject({ origem: "ia", tipo: "A" });
    expect(r.ganchos[3].texto).toContain("essa blusa");
    expect(r.modulos.length).toBeGreaterThan(0);
    expect(r.ctas).toEqual(["cta ia"]);
    expect(r.contexto[0]).toBe("dica");
    expect(r.apelido).toBe("Blusa");
    expect(r.origem).toBe("ia");
  });
  it("com 10 módulos da IA usa os dela e põe o de tamanhos (fora de Beleza)", () => {
    const r = juntarRoteiroIa({ ganchos: [{ texto: "g" }], modulos: Array.from({ length: 9 }, (_, i) => `M${i}: "x"`), ctas: ["c"] }, produto, curadoriaComTemplates());
    expect(r.modulos).toHaveLength(10);
    expect(r.modulos.at(-1)).toMatchObject({ obrig: true });
  });
  it("Livros, Casa e Outro não ganham tamanhos; Fitness ganha", () => {
    const ia = { ganchos: [{ texto: "g" }], modulos: Array.from({ length: 10 }, (_, i) => `M${i}: "x"`), ctas: ["c"] };
    for (const nicho of ["Livros", "Casa", "Outro", "Beleza"]) expect(juntarRoteiroIa(ia, { nome: "X", nicho }, curadoriaComTemplates()).modulos.some((m) => /Tamanhos/.test(m.texto))).toBe(false);
    for (const nicho of ["Moda", "Fitness"]) expect(juntarRoteiroIa(ia, { nome: "X", nicho }, curadoriaComTemplates()).modulos.at(-1)?.texto).toMatch(/Tamanhos \(obrigatório\)/);
  });
  it("nicho sem banco próprio (Livros) usa os ganchos de Moda como estrutura", () => {
    expect(roteiroDoBanco({ nome: "Devocional", nicho: "Livros" }, curadoriaComTemplates()).ganchos_alt).toHaveLength(2);
  });
  it("lixo devolve o banco", () => {
    const r = juntarRoteiroIa("oi", produto, curadoriaComTemplates());
    expect(r.origem).toBe("banco");
    expect(r.ganchos).toEqual(roteiroDoBanco(produto, curadoriaComTemplates()).ganchos);
  });
});

describe("copiarRoteiro", () => {
  it("copia com o nome novo e origem similar", () => {
    const de = roteiroExemplo();
    const r = copiarRoteiro(de, "Vestido");
    expect(r).toMatchObject({ nome: "Vestido", origem: "similar", ganchos: de.ganchos });
    r.ganchos[0].texto = "mudou";
    expect(de.ganchos[0].texto).not.toBe("mudou");
  });
});
