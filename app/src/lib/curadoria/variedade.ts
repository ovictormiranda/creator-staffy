// 18: nada de "o mesmo gancho de sempre" — escolhe os 16 com mistura de tipos e corta o que repete o histórico
// dela, o banco ou outro gancho já escolhido.
import { tipoDoPlaybook } from "./playbook";
import { normalizarFrase } from "./texto";

export const normalizar = normalizarFrase;

const palavras = (t: string) => normalizar(t).split(/[^a-z0-9]+/).filter(Boolean);
/** Palavras comuns que não dizem nada sobre a ideia do gancho. */
const VAZIAS = new Set([
  "que", "pra", "para", "com", "sem", "uma", "uns", "umas", "essa", "esse", "isso", "esta", "este", "isto", "quem",
  "como", "mais", "muito", "muita", "tem", "ela", "ele", "voce", "meu", "minha", "seu", "sua", "dos", "das", "nos",
  "nas", "por", "pelo", "pela", "aqui", "ali", "nao", "sim", "ate", "foi", "ser", "vai", "ter", "tao", "bem",
]);

/**
 * Mesma ideia: muitas palavras de conteúdo em comum (Jaccard ≥ 0,6) ou, com `prefixo`, as 5 primeiras palavras
 * iguais. O prefixo não vale contra o banco: as fórmulas do playbook ("Olha o que eu achei…") abrem igual de propósito.
 */
export function parecido(a: string, b: string, opts: { prefixo?: boolean } = {}): boolean {
  const pa = palavras(a);
  const pb = palavras(b);
  if ((opts.prefixo ?? true) && pa.length >= 5 && pb.length >= 5 && pa.slice(0, 5).join(" ") === pb.slice(0, 5).join(" ")) return true;
  const sa = new Set(pa.filter((w) => w.length >= 3 && !VAZIAS.has(w)));
  const sb = new Set(pb.filter((w) => w.length >= 3 && !VAZIAS.has(w)));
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
): { escolhidos: Candidato[]; resto: Candidato[]; repetidos: Candidato[] } {
  const alvo = ctx.alvo ?? 16;
  const escolhidos = new Set<number>();
  const repete = (c: Candidato, i: number) =>
    ctx.historico.some((h) => parecido(c.texto, h)) ||
    (c.base === undefined && ctx.banco.some((b) => parecido(c.texto, b, { prefixo: false }))) ||
    [...escolhidos].some((j) => j !== i && parecido(c.texto, cands[j].texto));
  const passada = (limites: { tipo: number; abertura: number; referencias: number }) => {
    for (let i = 0; i < cands.length && escolhidos.size < alvo; i++) {
      if (escolhidos.has(i)) continue;
      const c = cands[i];
      const lista = [...escolhidos].map((j) => cands[j]);
      if (lista.filter((x) => tipoDoPlaybook(x.tipo) === tipoDoPlaybook(c.tipo)).length >= limites.tipo) continue;
      if (lista.filter((x) => abertura(x.texto) === abertura(c.texto)).length >= limites.abertura) continue;
      if (c.base !== undefined && lista.filter((x) => x.base !== undefined).length >= limites.referencias) continue;
      if (repete(c, i)) continue;
      escolhidos.add(i);
    }
  };
  passada({ tipo: 2, abertura: MAX_ABERTURA, referencias: MAX_REFERENCIAS });
  if (escolhidos.size < alvo) passada({ tipo: 3, abertura: MAX_ABERTURA, referencias: MAX_REFERENCIAS });
  // antes de completar com o banco, volta quem só caiu pelos limites (nunca o que repete)
  if (escolhidos.size < alvo) passada({ tipo: Infinity, abertura: Infinity, referencias: Infinity });
  const ordem = [...escolhidos].sort((a, b) => a - b);
  const fora = cands.map((c, i) => ({ c, i })).filter(({ i }) => !escolhidos.has(i));
  return {
    escolhidos: ordem.map((i) => cands[i]),
    resto: fora.filter(({ c, i }) => !repete(c, i)).map(({ c }) => c),
    repetidos: fora.filter(({ c, i }) => repete(c, i)).map(({ c }) => c),
  };
}
