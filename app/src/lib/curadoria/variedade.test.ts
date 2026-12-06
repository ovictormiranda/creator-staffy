import { describe, expect, it } from "vitest";
import { TIPOS } from "./playbook";
import { abertura, parecido, selecionar, type Candidato } from "./variedade";

const PALAVRAS = ["caimento", "tecido", "bolso", "costura", "brilho", "cintura", "alça", "decote", "manga", "barra", "forro", "zíper", "botão", "gola", "renda", "cor"];
// frases bem diferentes entre si: aberturas e palavras distintas
const frase = (i: number, j = 0) => `${["Repara", "Sabe", "Quem", "Minha", "Achei", "Testei", "Paguei", "Ninguém", "Finalmente", "Cansada", "Essa", "Comprei", "Olha", "Pra", "Dizem", "Juro"][i % 16]} ${["nesse", "daquele", "do", "da", "um", "o", "a", "meu"][j % 8]} ${PALAVRAS[i % 16]} ${PALAVRAS[(i + j + 5) % 16]} número ${i}-${j}`;
const cand = (tipo: string, texto: string, extra: Partial<Candidato> = {}): Candidato => ({ tipo, texto, headline: "", acao: "", ...extra });
const mistos = (n: number) => Array.from({ length: n }, (_, i) => cand(TIPOS[i % TIPOS.length].nome, frase(i, Math.floor(i / 16))));

describe("variedade (18)", () => {
  it("parecido pega paráfrase e ignora frases diferentes", () => {
    expect(parecido("Ninguém acredita quando eu falo o preço dessa bermuda", "ninguém ACREDITA quando falo o preço dessa bermuda!")).toBe(true);
    expect(parecido("Dá pra acreditar que eu paguei menos de 60 reais", "Dá pra acreditar que eu paguei isso nessa calça")).toBe(true);
    expect(parecido("Repara nesse tecido", "Qual cor você levaria?")).toBe(false);
    expect(abertura("Gente, olha isso")).toBe("gente olha");
  });
  it("máximo 2 por tipo, sobe para 3 quando não fecha 16", () => {
    const r = selecionar(mistos(28), { historico: [], banco: [] });
    expect(r.escolhidos).toHaveLength(16);
    const por = (l: Candidato[]) => Math.max(...TIPOS.map((t) => l.filter((c) => c.tipo === t.nome).length));
    expect(por(r.escolhidos)).toBeLessThanOrEqual(2);
    expect(r.resto).toHaveLength(12);
    const poucos = Array.from({ length: 20 }, (_, i) => cand(TIPOS[i % 6].nome, frase(i, 0)));
    const r2 = selecionar(poucos, { historico: [], banco: [] });
    expect(r2.escolhidos).toHaveLength(16);
    expect(por(r2.escolhidos)).toBe(3);
  });
  it("corta parecido com o histórico dela", () => {
    const l = mistos(20);
    const r = selecionar(l, { historico: [l[0].texto + " hoje"], banco: [] });
    expect(r.escolhidos.map((c) => c.texto)).not.toContain(l[0].texto);
    expect(r.resto.map((c) => c.texto)).toContain(l[0].texto);
  });
  it("corta parecido com o banco, menos quando é referência (base)", () => {
    const l = mistos(20);
    l[1] = { ...l[1], base: 3 };
    const r = selecionar(l, { historico: [], banco: [l[0].texto, l[1].texto] });
    const t = r.escolhidos.map((c) => c.texto);
    expect(t).not.toContain(l[0].texto);
    expect(t).toContain(l[1].texto);
  });
  it("no máximo 3 referências", () => {
    const l = mistos(24).map((c, i) => (i < 6 ? { ...c, base: i } : c));
    expect(selecionar(l, { historico: [], banco: [] }).escolhidos.filter((c) => c.base !== undefined)).toHaveLength(3);
  });
  it("no máximo 2 com a mesma abertura", () => {
    const l = mistos(24).map((c, i) => (i < 5 ? { ...c, texto: "Gente olha " + frase(i + 3).split(" ").slice(2).join(" ") } : c));
    expect(selecionar(l, { historico: [], banco: [] }).escolhidos.filter((c) => abertura(c.texto) === "gente olha")).toHaveLength(2);
  });
  it("tipos com grafia diferente contam como o mesmo tipo do playbook", () => {
    const l = [cand("Âncora/choque de preço", frase(1)), cand("ancora de preço", frase(2)), cand("Âncora", frase(3)), ...mistos(28).slice(4)];
    const r = selecionar(l, { historico: [], banco: [] });
    expect(r.escolhidos.filter((c) => c.texto === frase(1) || c.texto === frase(2) || c.texto === frase(3))).toHaveLength(2);
  });
  it("resto mantém a ordem", () => {
    const r = selecionar(mistos(28), { historico: [], banco: [] });
    const ordem = mistos(28).map((c) => c.texto);
    const idx = r.resto.map((c) => ordem.indexOf(c.texto));
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });
});
