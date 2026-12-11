import { describe, expect, it } from "vitest";
import { TIPOS } from "./playbook";
import { promptCritico, promptGanchoUnico, promptRedator, respostaCritico, respostaRedator, type EntradaRedator } from "./prompts";

const base: EntradaRedator = {
  nome: "Regata Poliamida",
  nicho: "Fitness",
  descricao: "Regata de alça fina, tecido gelado",
  fotos: 2,
  exemplos: [{ t: "Dor/corpo específico", g: "Meninas que não gostam de ir de top pra academia", h: "SEM TOP", v: 900_000, c: "@laiz" }],
  historico: ["Essa calça é daquelas que todo mundo pergunta"],
  edicoes: [{ antes: "Olha essa regata linda", depois: "Repara no caimento dessa regata" }],
  ganchos: 28,
};

describe("prompts (18)", () => {
  it("redator leva playbook, exemplos numerados, histórico, edições e pede N ganchos", () => {
    const p = promptRedator(base);
    for (const t of TIPOS) expect(p).toContain(t.nome);
    expect(p).toContain("[0] (Dor/corpo específico, 900.000 views) Meninas que não gostam de ir de top pra academia");
    expect(p).toContain("Essa calça é daquelas que todo mundo pergunta");
    expect(p).toContain("Repara no caimento dessa regata");
    expect(p).toContain("28 ganchos");
    expect(p).toContain("Regata de alça fina, tecido gelado");
    expect(p).toMatch(/2 fotos/);
  });
  it("redator não pede curtos", () => {
    expect(promptRedator(base)).not.toContain('"curtos"');
    expect(promptRedator(base)).not.toMatch(/vídeos curtos|só com música/i);
  });
  it("redator sem fotos nem descrição pede [colchetes]", () => {
    const p = promptRedator({ ...base, fotos: 0, descricao: undefined });
    expect(p).not.toMatch(/fotos? do produto/);
    expect(p).toMatch(/sem foto nem descrição/i);
    expect(p).toContain("[colchetes]");
  });
  it("redator em Moda e Fitness manda não incluir tamanhos nos módulos; em Beleza não", () => {
    expect(promptRedator(base)).toMatch(/NÃO inclua tamanhos/);
    expect(promptRedator({ ...base, nicho: "Beleza" })).not.toMatch(/NÃO inclua tamanhos/);
  });
  it("redator limita histórico a 60 frases", () => {
    const historico = Array.from({ length: 80 }, (_, i) => `frase antiga ${i}`);
    const p = promptRedator({ ...base, historico });
    expect(p).toContain("frase antiga 59");
    expect(p).not.toContain("frase antiga 60");
  });
  it("crítico leva os ganchos numerados e o histórico e pede notas", () => {
    const p = promptCritico({ nome: "Regata", angulos: ["tecido gelado"], ganchos: [{ tipo: "Achado/descoberta", texto: "Achei a regata", headline: "ACHADO", acao: "entra" }], historico: ["velho"] });
    expect(p).toContain("[0] Achado/descoberta | Achei a regata | ACHADO | entra");
    expect(p).toContain("velho");
    expect(p).toContain("tecido gelado");
    expect(p).toMatch(/nota/i);
  });
  it("gancho único pede um dos tipos que faltam e não repete atuais nem histórico", () => {
    const p = promptGanchoUnico({ nome: "Regata", nicho: "Fitness", contexto: ["tecido gelado"], atuais: ["Gancho atual"], historico: ["Gancho de outro produto"], exemplos: base.exemplos, edicoes: [], tiposFaltando: ["Comparação/dupe", "Unboxing/teste"] });
    expect(p).toContain("Comparação/dupe");
    expect(p).toContain("Gancho atual");
    expect(p).toContain("Gancho de outro produto");
    expect(p).toMatch(/UM gancho/);
  });
  it("respostaRedator aceita JSON válido e descarta gancho sem texto", () => {
    const r = respostaRedator.parse({ angulos: ["a"], ganchos: [{ tipo: "X", texto: " Oi ", headline: "H", acao: "A", base: 0 }, { tipo: "Y", texto: "  " }], modulos: ["Tecido: \"x\""], ctas: ["c"] });
    expect(r.ganchos).toEqual([{ tipo: "X", texto: "Oi", headline: "H", acao: "A", base: 0 }]);
  });
  it("C1: campos null não derrubam a resposta nem descartam o gancho", () => {
    const r = respostaRedator.parse({ nome: null, substantivo: null, contexto: null, angulos: null, ganchos: [{ tipo: "X", texto: "Oi", headline: null, acao: null, base: null }], modulos: ["m"], ctas: ["c"] });
    expect(r.ganchos).toEqual([{ tipo: "X", texto: "Oi", headline: "", acao: "" }]);
    expect(r.angulos).toEqual([]);
  });
  it("C1/I1: os modelos de JSON não sugerem base em todo gancho nem texto (opcional)", () => {
    expect(promptRedator(base)).not.toContain('"base":0');
    const c = promptCritico({ nome: "R", angulos: [], ganchos: [], historico: [] });
    expect(c).not.toContain("(opcional)");
  });
  it("I1: crítico com texto null, vazio ou '(opcional)' mantém a nota e não troca o texto", () => {
    const r = respostaCritico.parse({ ganchos: [{ i: 0, nota: 9, texto: null, headline: "" }, { i: 1, nota: 8, texto: "(opcional)", headline: "(opcional)" }] });
    expect(r.ganchos).toEqual([{ i: 0, nota: 9 }, { i: 1, nota: 8 }]);
  });
  it("respostaCritico aceita i/nota e ignora campos extras", () => {
    const r = respostaCritico.parse({ ganchos: [{ i: 2, nota: 9, texto: "afiado", porque: "x" }], extra: 1 });
    expect(r.ganchos[0]).toEqual({ i: 2, nota: 9, texto: "afiado" });
  });
});

describe("formato no redator (28)", () => {
  it("bloco FORMATO e CORES entram; sem formato o prompt é o de sempre", () => {
    const p = promptRedator({ ...base, formato: { formato: "tres_formas", cores: ["preto", "verde"], coresModo: "parte" } });
    expect(p).toContain("FORMATO DESTA GRAVAÇÃO: 1 peça 3 formas de usar");
    expect(p).toContain("Look 1");
    expect(p).toContain("CORES DA PEÇA: preto, verde");
    expect(promptRedator({ ...base, formato: { formato: "livre", cores: [], coresModo: "nao" } })).toBe(promptRedator(base));
  });
  it("gancho único recebe o bloco do formato", () => {
    const p = promptGanchoUnico({ nome: "x", nicho: "Moda", contexto: [], atuais: [], historico: [], exemplos: [], edicoes: [], tiposFaltando: ["Curiosidade"], bloco: "FORMATO DESTA GRAVAÇÃO: Comparação de preço. NUNCA cite marca" });
    expect(p).toContain("NUNCA cite marca");
  });
});

describe("passo 3 nos formatos de looks (28, revisão)", () => {
  it("looks: os módulos começam pelos looks e completam com atributos; livre continua como antes", () => {
    const p = promptRedator({ ...base, formato: { formato: "tres_ocasioes", cores: [], coresModo: "nao" } });
    expect(p).toMatch(/comece pelos módulos de look/i);
    expect(promptRedator(base)).not.toMatch(/comece pelos módulos de look/i);
  });
});

describe("ganchos dentro do formato (30)", () => {
  it("formato que não é Livre não exige 8 tipos; Livre continua igual", () => {
    const p = promptRedator({ ...base, formato: { formato: "cores", cores: ["preto", "verde"], coresModo: "todos" } });
    expect(p).not.toContain("pelo menos 8 tipos");
    expect(p).toMatch(/TODOS os ganchos seguem o FORMATO/);
    expect(promptRedator(base)).toContain("pelo menos 8 tipos");
  });
});
