// Ordem dos takes na gravação pelo app (07c2): a mesma do roteiro para consultar (gancho, módulo/corpo,
// final; no vídeo único, as cenas), cenário por cenário.
import type { Cenario, Take } from "@/lib/preparacao/regras";

export type Parte = "gancho" | "corpo" | "final" | "cena";
export interface Posicao {
  cenario: number;
  parte: Parte;
  i: number;
}
export interface Passo extends Posicao {
  take: Take;
  total: number;
}

const GRUPO: Record<Parte, (c: Cenario) => Take[]> = {
  gancho: (c) => c.g,
  corpo: (c) => c.m,
  final: (c) => c.c,
  cena: (c) => c.cenas ?? [],
};

export const takesDe = (c: Cenario, p: Parte): Take[] => GRUPO[p](c) ?? [];

export function partesDe(c: Cenario): Parte[] {
  if (c.cenas) return c.cenas.length ? ["cena"] : [];
  return (["gancho", "corpo", "final"] as const).filter(
    (p) => takesDe(c, p).length > 0,
  );
}

/** Todas as posições, na ordem da gravação. */
function sequencia(cs: Cenario[]): Posicao[] {
  return cs.flatMap((c, ci) =>
    partesDe(c).flatMap((parte) =>
      takesDe(c, parte).map((_, i) => ({ cenario: ci + 1, parte, i })),
    ),
  );
}
const igual = (a: Posicao, b: Posicao) =>
  a.cenario === b.cenario && a.parte === b.parte && a.i === b.i;
const indice = (cs: Cenario[], p: Posicao) =>
  sequencia(cs).findIndex((x) => igual(x, p));

export function passo(cs: Cenario[], p: Posicao): Passo {
  const lista = takesDe(cs[p.cenario - 1], p.parte);
  return { ...p, take: lista[p.i], total: lista.length };
}

export function proximo(cs: Cenario[], p: Posicao): Posicao | null {
  const s = sequencia(cs);
  const i = s.findIndex((x) => igual(x, p));
  return i >= 0 && i + 1 < s.length ? s[i + 1] : null;
}

export function anterior(cs: Cenario[], p: Posicao): Posicao | null {
  const i = indice(cs, p);
  return i > 0 ? sequencia(cs)[i - 1] : null;
}

export function trocarParte(
  cs: Cenario[],
  p: Posicao,
  d: 1 | -1,
): Posicao | null {
  const ps = partesDe(cs[p.cenario - 1]);
  const alvo = ps[ps.indexOf(p.parte) + d];
  return alvo ? { cenario: p.cenario, parte: alvo, i: 0 } : null;
}

export function trocarCenario(
  cs: Cenario[],
  p: Posicao,
  d: 1 | -1,
): Posicao | null {
  for (let c = p.cenario + d; c >= 1 && c <= cs.length; c += d) {
    const primeira = partesDe(cs[c - 1])[0];
    if (primeira) return { cenario: c, parte: primeira, i: 0 };
  }
  return null;
}

/** Primeiro take ainda não marcado como feito; com tudo feito, o último. */
export function primeiroNaoFeito(
  cs: Cenario[],
  feitos: Record<string, unknown>,
): Posicao {
  const s = sequencia(cs);
  return s.find((x) => !feitos[passo(cs, x).take.k]) ?? s[s.length - 1];
}
