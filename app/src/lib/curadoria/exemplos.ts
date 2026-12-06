// 18: exemplos reais para o prompt, sorteados entre os melhores de cada tipo — cada produto vê um conjunto diferente.
import type { Curadoria, Exemplo } from "@/lib/preparacao/tipos";
import { TIPOS, tipoDoPlaybook } from "./playbook";

const TOPO = 8;

function semente(s: string): () => number {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sorteio com peso, sem repetir. */
function sortear<T>(itens: T[], peso: (x: T) => number, n: number, rnd: () => number): T[] {
  const resto = [...itens];
  const out: T[] = [];
  while (out.length < n && resto.length) {
    const total = resto.reduce((s, x) => s + peso(x), 0);
    let r = rnd() * total;
    let i = 0;
    while (i < resto.length - 1 && (r -= peso(resto[i])) > 0) i++;
    out.push(resto.splice(i, 1)[0]);
  }
  return out;
}

export function escolherExemplos(
  nicho: string,
  c: Pick<Curadoria, "exemplos" | "exemplosDeTodos">,
  sementeTexto: string,
  opts: { porTipo?: number; total?: number } = {},
): Exemplo[] {
  const porTipo = opts.porTipo ?? 2;
  const total = opts.total ?? 24;
  const rnd = semente(`${sementeTexto}|${nicho}`);
  const out: Exemplo[] = [];
  for (const tipo of TIPOS) {
    const doTipo = (lista: Exemplo[]) => lista.filter((e) => tipoDoPlaybook(e.t) === tipo.nome).sort((a, b) => (b.v ?? 0) - (a.v ?? 0)).slice(0, TOPO);
    const peso = (e: Exemplo) => Math.max(1, e.v ?? tipo.mediana);
    const proprios = sortear(doTipo(c.exemplos), peso, porTipo, rnd);
    const usados = new Set(proprios.map((e) => e.g));
    const extras = proprios.length < porTipo ? sortear(doTipo(c.exemplosDeTodos.filter((e) => !usados.has(e.g))), peso, porTipo - proprios.length, rnd) : [];
    out.push(...proprios, ...extras);
  }
  return out.slice(0, total);
}
