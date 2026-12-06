import { describe, expect, it } from "vitest";
import type { Exemplo } from "@/lib/preparacao/tipos";
import { escolherExemplos } from "./exemplos";
import { TIPOS } from "./playbook";

const banco = (prefixo: string, porTipo: number): Exemplo[] =>
  TIPOS.flatMap((t) => Array.from({ length: porTipo }, (_, i) => ({ t: t.nome, g: `${prefixo} ${t.nome} ${i}`, v: (porTipo - i) * 1000 })));

describe("escolherExemplos (18)", () => {
  const cur = { exemplos: banco("moda", 30), exemplosDeTodos: banco("todos", 3) };
  it("mesma semente, mesmos exemplos; sementes diferentes mudam o conjunto", () => {
    const a = escolherExemplos("Moda", cur, "produto-1").map((e) => e.g);
    expect(escolherExemplos("Moda", cur, "produto-1").map((e) => e.g)).toEqual(a);
    const b = escolherExemplos("Moda", cur, "produto-2").map((e) => e.g);
    expect(b).not.toEqual(a);
  });
  it("sorteia só entre os 8 de mais views de cada tipo", () => {
    for (const s of ["a", "b", "c", "d"]) {
      for (const e of escolherExemplos("Moda", cur, s)) expect(Number(e.g.split(" ").pop())).toBeLessThan(8);
    }
  });
  it("no máximo 2 por tipo e 24 no total", () => {
    const r = escolherExemplos("Moda", cur, "x");
    expect(r.length).toBeLessThanOrEqual(24);
    const porTipo = new Map<string, number>();
    for (const e of r) porTipo.set(e.t, (porTipo.get(e.t) ?? 0) + 1);
    expect(Math.max(...porTipo.values())).toBeLessThanOrEqual(2);
    expect(r.length).toBe(22);
  });
  it("nicho Casa sem banco usa os exemplos de todos os nichos (Outro incluso)", () => {
    const r = escolherExemplos("Casa", { exemplos: [], exemplosDeTodos: banco("geral", 2) }, "s");
    expect(r.length).toBe(22);
    expect(r.every((e) => e.g.startsWith("geral"))).toBe(true);
  });
  it("nicho com poucos exemplos completa os tipos que faltam com os de todos", () => {
    const r = escolherExemplos("Fitness", { exemplos: banco("fit", 1).slice(0, 3), exemplosDeTodos: banco("geral", 2) }, "s");
    expect(r.filter((e) => e.g.startsWith("fit"))).toHaveLength(3);
    expect(r.length).toBe(22);
  });
  it("sem nenhum exemplo devolve []", () => {
    expect(escolherExemplos("Livros", { exemplos: [], exemplosDeTodos: [] }, "s")).toEqual([]);
  });
});
