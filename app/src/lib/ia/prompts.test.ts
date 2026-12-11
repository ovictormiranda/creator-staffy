import { describe, expect, it } from "vitest";
import { roteiroExemplo } from "@/lib/preparacao/__dourado__/fixtures";
import { lerJson, promptItem, promptRoteiro } from "./prompts";

const exemplos = Array.from({ length: 20 }, (_, i) => ({ t: "Choque", g: `exemplo ${i}`, h: i === 0 ? "headline zero" : undefined }));

describe("promptItem", () => {
  it("gancho: contexto, atuais, até 15 exemplos e as edições dela", () => {
    const p = promptItem("gancho", { produto: roteiroExemplo(), atuais: ["Gancho 1", "Gancho 2"], exemplos, edicoes: [{ antes: "a velha", depois: "a nova" }] });
    expect(p).toContain('(nicho Moda) a montar o roteiro de gravação do produto "Blusa canelada"');
    expect(p).toContain("Tecido canelado.\nVeste bem.");
    expect(p).toContain("- Gancho 1\n- Gancho 2");
    expect(p).toContain("- [Choque] exemplo 0 | headline: headline zero");
    expect(p).toContain("exemplo 14");
    expect(p).not.toContain("exemplo 15");
    expect(p).toContain("- antes: a velha\n  depois: a nova");
    expect(p).toContain('{"tipo":"…","texto":"…","headline":"…","acao":"…"}');
  });
  it("sem edições não traz a parte do jeito dela; CTA e módulo pedem só texto", () => {
    const c = promptItem("cta", { produto: roteiroExemplo(), atuais: [], exemplos, edicoes: [] });
    expect(c).not.toContain("Como ela costuma editar");
    expect(c).toContain("carrinho laranja");
    expect(c).toContain('Responda só com JSON: {"texto":"…"}');
    expect(promptItem("modulo", { produto: roteiroExemplo(), atuais: [], exemplos, edicoes: [] })).toContain("UM módulo de corpo");
  });
});

describe("promptRoteiro", () => {
  it("12 exemplos, nicho e o pedido de JSON; fora de Beleza pede para não incluir tamanhos", () => {
    const p = promptRoteiro({ nome: "Vestido", nicho: "Moda", exemplos, refs: [] });
    expect(p).toContain("exemplo 11");
    expect(p).not.toContain("exemplo 12");
    expect(p).toContain("Produto: Vestido");
    expect(p).toContain('"ganchos":[16 itens');
    expect(p).toContain("NÃO inclua tamanhos");
    expect(promptRoteiro({ nome: "Batom", nicho: "Beleza", exemplos, refs: [] })).not.toContain("NÃO inclua tamanhos");
    expect(promptRoteiro({ nome: "Devocional", nicho: "Livros", exemplos, refs: [] })).not.toContain("NÃO inclua tamanhos");
    expect(promptRoteiro({ nome: "Legging", nicho: "Fitness", exemplos, refs: [] })).toContain("NÃO inclua tamanhos");
  });
});

describe("promptRoteiro com a descrição dela (09)", () => {
  it("leva a descrição e avisa das fotos quando houver", () => {
    const p = promptRoteiro({ nome: "Calça", nicho: "Moda", exemplos, refs: [], descricao: "pantalona, cintura alta", fotos: 2 });
    expect(p).toContain("Descrição dela: pantalona, cintura alta");
    expect(p).toContain("2 fotos do produto");
    expect(promptRoteiro({ nome: "Calça", nicho: "Moda", exemplos, refs: [] })).not.toContain("Descrição dela");
  });
});

describe("lerJson", () => {
  it("lê JSON puro, com cercas e com texto em volta", () => {
    expect(lerJson('{"texto":"a"}')).toEqual({ texto: "a" });
    expect(lerJson('```json\n{"texto":"b"}\n```')).toEqual({ texto: "b" });
    expect(lerJson('Aqui está: {"texto":"c"} pronto')).toEqual({ texto: "c" });
  });
  it("texto que não é JSON → null", () => {
    expect(lerJson("não sei")).toBeNull();
    expect(lerJson("{quebrado")).toBeNull();
  });
});

describe("promptItem com formato (28, revisão)", () => {
  it("o FORMATO vale mais que o formato padrão do pedido", () => {
    const p = promptItem("modulo", { produto: roteiroExemplo(), atuais: [], exemplos: [], edicoes: [], bloco: "FORMATO DESTA GRAVAÇÃO: 1 peça 3 formas de usar." });
    expect(p).toMatch(/siga o FORMATO acima/i);
    expect(promptItem("modulo", { produto: roteiroExemplo(), atuais: [], exemplos: [], edicoes: [] })).not.toMatch(/siga o FORMATO/i);
  });
});
