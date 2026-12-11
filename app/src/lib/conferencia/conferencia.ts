// 26: conferência do roteiro antes de gravar — o material que vai para a IA, a assinatura (para saber se ficou
// desatualizada) e o resultado montado a partir das duas respostas (avaliador e sugestor).
import { z } from "zod";
import { atual } from "@/lib/preparacao/regras";
import type { Kind, Sessao } from "@/lib/preparacao/tipos";

export type Criterio = "ganchos" | "entrega" | "historia" | "ctas";
export const ROTULO_CRITERIO: Record<Criterio, string> = {
  ganchos: "Ganchos prendem",
  entrega: "Corpo entrega a promessa",
  historia: "Combinações contam história",
  ctas: "CTAs fecham",
};
export type Papel = "abre" | "mostra" | "prova" | "detalhe" | "preco" | "fecha";

export interface Material {
  ganchos: { k: number; texto: string; headline: string }[];
  modulos: { k: number; texto: string }[];
  ctas: { k: number; texto: string }[];
}
export interface Avaliacao {
  nota: number;
  justificativa: string;
  criterios: { chave: Criterio; nota: number; frase: string }[];
  variedade: string | null;
  problemas: { kind: Kind; k: number; problema: string; prioridade: number }[];
  faltam: { gancho: number; falta: string }[];
  marcas: { kind: Kind; k: number; papel: string; exige: string | null }[];
}
export interface Sugestoes {
  sugestoes: { kind: Kind; k: number; texto: string; headline?: string; porque: string }[];
  novosModulos: { texto: string; porque: string }[];
}
export interface Sugestao {
  id: string;
  kind: Kind;
  /** null = módulo novo */
  k: number | null;
  atual: string;
  texto: string;
  headline?: string;
  porque: string;
  /** a que mais sobe a nota */
  ganho: boolean;
  estado: "aberta" | "aceita" | "recusada";
}
export interface Conferencia {
  nota: number;
  justificativa: string;
  criterios: Avaliacao["criterios"];
  variedade: string | null;
  problemas: { kind: Kind; k: number; problema: string }[];
  sugestoes: Sugestao[];
  marcas: Avaliacao["marcas"];
  em: number;
  assinatura: string;
  /** o sugestor falhou: só a nota e os problemas */
  parcial: boolean;
}

export function materialDaSessao(s: Sessao): Material {
  return {
    ganchos: (s.ganchos ?? []).map((sl, k) => {
      const g = atual(sl);
      return { k, texto: String(g?.texto ?? ""), headline: String(g?.headline ?? "") };
    }),
    // 30: o módulo obrigatório (tamanhos) o app monta; não entra na conferência
    modulos: (s.mod_sel ?? []).filter((k) => s.modulos?.[k] && !s.modulos[k].obrig).map((k) => ({ k, texto: String(s.modulos[k].texto ?? "") })),
    ctas: (s.ctas ?? []).map((sl, k) => ({ k, texto: String(atual(sl)?.texto ?? "") })),
  };
}

/** Impressão dos textos que a conferência viu (muda quando qualquer texto ou a escolha de módulos muda). */
export function assinatura(s: Sessao): string {
  const m = materialDaSessao(s);
  const txt = JSON.stringify([m.ganchos.map((g) => [g.texto, g.headline]), m.modulos.map((x) => [x.k, x.texto]), m.ctas.map((c) => c.texto)]);
  let h = 5381;
  for (let i = 0; i < txt.length; i++) h = ((h << 5) + h + txt.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export const desatualizada = (c: Pick<Conferencia, "assinatura"> | undefined, s: Sessao) => !c || c.assinatura !== assinatura(s);

function textoAtual(m: Material, kind: Kind, k: number): string | null {
  if (kind === "ganchos") return m.ganchos.find((g) => g.k === k)?.texto ?? null;
  if (kind === "modulos") return m.modulos.find((x) => x.k === k)?.texto ?? null;
  return m.ctas.find((c) => c.k === k)?.texto ?? null;
}

export function montarConferencia(av: Avaliacao, sug: Sugestoes | null, m: Material, em: number, sig: string): Conferencia {
  const validos = av.problemas.filter((p) => textoAtual(m, p.kind, p.k) !== null).sort((a, b) => b.prioridade - a.prioridade);
  const prioridade = (kind: Kind, k: number) => validos.find((p) => p.kind === kind && p.k === k)?.prioridade ?? 0;
  const deItens: Sugestao[] = (sug?.sugestoes ?? [])
    .filter((x) => textoAtual(m, x.kind, x.k) !== null && x.texto.trim() && x.texto.trim() !== textoAtual(m, x.kind, x.k))
    .sort((a, b) => prioridade(b.kind, b.k) - prioridade(a.kind, a.k))
    .map((x, i) => ({ id: `${em.toString(36)}-${x.kind}-${x.k}-${i}`, kind: x.kind, k: x.k, atual: textoAtual(m, x.kind, x.k)!, texto: x.texto.trim(), ...(x.headline ? { headline: x.headline } : {}), porque: x.porque, ganho: false, estado: "aberta" as const }));
  const novos: Sugestao[] = (sug?.novosModulos ?? [])
    .filter((x) => x.texto.trim())
    .map((x, i) => ({ id: `${em.toString(36)}-novo-${i}`, kind: "modulos" as const, k: null, atual: "", texto: x.texto.trim(), porque: x.porque, ganho: false, estado: "aberta" as const }));
  const sugestoes = [...deItens, ...novos];
  if (sugestoes.length) sugestoes[0] = { ...sugestoes[0], ganho: true };
  return {
    nota: Math.max(0, Math.min(10, Math.round(av.nota * 2) / 2)),
    justificativa: av.justificativa,
    criterios: av.criterios,
    variedade: av.variedade,
    problemas: validos.map(({ kind, k, problema }) => ({ kind, k, problema })),
    sugestoes,
    marcas: av.marcas.filter((x) => textoAtual(m, x.kind, x.k) !== null),
    em,
    assinatura: sig,
    parcial: sug === null,
  };
}

const kindZ = z.enum(["ganchos", "modulos", "ctas"]);
const conferenciaZ = z.looseObject({
  nota: z.number(),
  justificativa: z.string(),
  criterios: z.array(z.looseObject({ chave: z.enum(["ganchos", "entrega", "historia", "ctas"]), nota: z.number(), frase: z.string() })),
  variedade: z.string().nullable(),
  problemas: z.array(z.looseObject({ kind: kindZ, k: z.number(), problema: z.string() })),
  sugestoes: z.array(
    z.looseObject({
      id: z.string(),
      kind: kindZ,
      k: z.number().nullable(),
      atual: z.string(),
      texto: z.string(),
      headline: z.string().optional(),
      porque: z.string(),
      ganho: z.boolean(),
      estado: z.enum(["aberta", "aceita", "recusada"]),
    }),
  ),
  marcas: z.array(z.looseObject({ kind: kindZ, k: z.number(), papel: z.string(), exige: z.string().nullable() })),
  em: z.number(),
  assinatura: z.string(),
  parcial: z.boolean(),
});

/** 29: a conferência guardada na sessão só vale se tiver o formato esperado (versão antiga ou dado ruim = sem conferência). */
export function lerConferencia(x: unknown): Conferencia | null {
  const r = conferenciaZ.safeParse(x);
  return r.success ? (r.data as Conferencia) : null;
}
