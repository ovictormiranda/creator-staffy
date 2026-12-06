// 18: nada de "o mesmo gancho de sempre" — escolhe os 16 com mistura de tipos e corta o que repete o histórico
// dela, o banco ou outro gancho já escolhido.
import { tipoDoPlaybook } from "./playbook";
import { normalizarFrase } from "./texto";

export const normalizar = normalizarFrase;

const palavras = (t: string) => normalizar(t).split(/[^a-z0-9]+/).filter(Boolean);

/** Mesma ideia: muitas palavras em comum (Jaccard ≥ 0,6 nas de 3+ letras) ou as 5 primeiras palavras iguais. */
export function parecido(a: string, b: string): boolean {
  const pa = palavras(a);
  const pb = palavras(b);
  if (pa.length >= 5 && pb.length >= 5 && pa.slice(0, 5).join(" ") === pb.slice(0, 5).join(" ")) return true;
  const sa = new Set(pa.filter((w) => w.length >= 3));
  const sb = new Set(pb.filter((w) => w.length >= 3));
  if (!sa.size || !sb.size) return false;
  let comuns = 0;
  for (const w of sa) if (sb.has(w)) comuns++;
  return comuns / (sa.size + sb.size - comuns) >= 0.6;
}

/** As 2 primeiras palavras, normalizadas. */
export function abertura(t: string): string {
  return palavras(t).slice(0, 2).join(" ");
}

export interface Candidato {
  tipo: string;
  texto: string;
  headline: string;
  acao: string;
  /** Índice do exemplo do banco que este gancho adapta (gancho "referência"). */
  base?: number;
  nota?: number;
}

const MAX_ABERTURA = 2;
const MAX_REFERENCIAS = 3;

export function selecionar(
  cands: Candidato[],
  ctx: { historico: string[]; banco: string[]; alvo?: number },
): { escolhidos: Candidato[]; resto: Candidato[] } {
  const alvo = ctx.alvo ?? 16;
  const escolhidos = new Set<number>();
  const repetido = (c: Candidato, i: number) =>
    ctx.historico.some((h) => parecido(c.texto, h)) ||
    (c.base === undefined && ctx.banco.some((b) => parecido(c.texto, b))) ||
    [...escolhidos].some((j) => j !== i && parecido(c.texto, cands[j].texto));
  const passada = (maxTipo: number) => {
    for (let i = 0; i < cands.length && escolhidos.size < alvo; i++) {
      if (escolhidos.has(i)) continue;
      const c = cands[i];
      const lista = [...escolhidos].map((j) => cands[j]);
      if (lista.filter((x) => tipoDoPlaybook(x.tipo) === tipoDoPlaybook(c.tipo)).length >= maxTipo) continue;
      if (lista.filter((x) => abertura(x.texto) === abertura(c.texto)).length >= MAX_ABERTURA) continue;
      if (c.base !== undefined && lista.filter((x) => x.base !== undefined).length >= MAX_REFERENCIAS) continue;
      if (repetido(c, i)) continue;
      escolhidos.add(i);
    }
  };
  passada(2);
  if (escolhidos.size < alvo) passada(3);
  const ordem = [...escolhidos].sort((a, b) => a - b);
  return {
    escolhidos: ordem.map((i) => cands[i]),
    resto: cands.filter((_, i) => !escolhidos.has(i)),
  };
}
