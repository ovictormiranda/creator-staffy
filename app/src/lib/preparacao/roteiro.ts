// Roteiro do produto (roteiros.conteudo, formato do protótipo).
import { letraDoNicho, temTamanhos } from "./produtos";
import type { Curadoria, ItemGancho, RoteiroProduto } from "./tipos";

/** Lê o conteúdo guardado; completa listas e nome/nicho; sem ganchos, módulos ou CTAs não serve para preparar. */
export function normalizarRoteiro(v: unknown, produto: { nome: string; nicho: string }): RoteiroProduto | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const r = v as Partial<RoteiroProduto>;
  const cheia = (x: unknown) => Array.isArray(x) && x.length > 0;
  if (!cheia(r.ganchos) || !cheia(r.modulos) || !cheia(r.ctas)) return null;
  return {
    ...r,
    nome: typeof r.nome === "string" && r.nome ? r.nome : produto.nome,
    nicho: typeof r.nicho === "string" && r.nicho ? r.nicho : produto.nicho,
    contexto: Array.isArray(r.contexto) ? r.contexto.map(String) : [],
    ganchos: r.ganchos!,
    ganchos_alt: Array.isArray(r.ganchos_alt) ? r.ganchos_alt : [],
    modulos: r.modulos!,
    ctas: r.ctas!,
    ctas_alt: Array.isArray(r.ctas_alt) ? r.ctas_alt : [],
  };
}

export const MODULO_TAMANHOS = 'Tamanhos (obrigatório): "Veste do [P] ao [GG]. Eu uso [P] e visto [36]."';

/** Roteiro montado do banco do nicho (roteiroModelo do protótipo, app.js:645-651). */
export function roteiroDoBanco(produto: { nome: string; nicho: string }, c: Curadoria, substantivo?: string | null): RoteiroProduto {
  const k = letraDoNicho(produto.nicho);
  const o = substantivo || "esse achadinho";
  const O = o[0].toUpperCase() + o.slice(1);
  const tps: ItemGancho[] = c.templates
    .filter((t) => t.nichos.includes(k))
    .map((t) => ({ tipo: t.tipo, texto: t.texto.split("{o}").join(o).split("{O}").join(O), headline: t.headline, acao: t.acao, ref: t.ref, link: t.link, origem: "banco" }));
  return {
    nome: produto.nome,
    nicho: produto.nicho,
    contexto: ["Produto adicionado por você.", "Roteiro montado a partir do banco de ganchos do nicho. Troque os [colchetes] pelos dados reais do produto."],
    ganchos: tps.slice(0, 16),
    ganchos_alt: tps.slice(16),
    modulos: c.modulosBase.map((t) => ({ texto: t, obrig: /obrigatório/i.test(t) })),
    ctas: c.ctax.slice(0, 6),
    ctas_alt: c.ctax.slice(6),
    refs: [],
    origem: "banco",
  };
}

const cheia = (a: unknown): a is unknown[] => Array.isArray(a) && a.length > 0;

/** Mescla a resposta da IA com o banco do nicho (gerarRoteiro do protótipo, app.js:653-676). Lixo → o banco. */
export function juntarRoteiroIa(
  json: unknown,
  produto: { nome: string; nicho: string },
  c: Curadoria,
  extras: { ganchosAlt?: ItemGancho[]; ctasAlt?: string[] } = {},
): RoteiroProduto {
  const r = (json && typeof json === "object" && !Array.isArray(json) ? json : {}) as Record<string, unknown>;
  const subst = typeof r.substantivo === "string" ? r.substantivo : null;
  const mb = roteiroDoBanco(produto, c, subst);
  const g: ItemGancho[] = cheia(r.ganchos)
    ? (r.ganchos as Record<string, unknown>[])
        .filter((x) => x && typeof x.texto === "string" && x.texto.trim())
        .map((x) => ({
          tipo: String(x.tipo || "IA"),
          texto: String(x.texto),
          headline: String(x.headline || ""),
          acao: String(x.acao || ""),
          ref: typeof x.ref === "string" ? x.ref : "",
          link: typeof x.link === "string" ? x.link : "",
          ...(typeof x.base === "string" ? { base: x.base } : {}),
          origem: "ia",
        }))
    : [];
  const mods: { texto: string; obrig: boolean }[] = cheia(r.modulos) ? r.modulos.filter((x): x is string => typeof x === "string" && !!x.trim()).map((t) => ({ texto: t, obrig: false })) : [];
  const ctas = cheia(r.ctas) ? r.ctas.filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, 6) : [];
  if (!g.length && !mods.length && !ctas.length) return mb;
  if (temTamanhos(produto.nicho)) mods.push({ texto: MODULO_TAMANHOS, obrig: true });
  return {
    ...mb,
    nome: produto.nome,
    apelido: typeof r.nome === "string" ? r.nome : "",
    contexto: cheia(r.contexto) ? r.contexto.map(String).concat(mb.contexto.slice(0, 1)) : mb.contexto,
    ganchos: g.length >= 16 ? g.slice(0, 16) : g.concat(mb.ganchos).slice(0, 16),
    ganchos_alt: [...(extras.ganchosAlt ?? []), ...mb.ganchos.concat(mb.ganchos_alt)].filter((x) => !g.slice(0, 16).some((y) => y.texto === x.texto)),
    modulos: mods.length >= 10 ? mods : mb.modulos,
    ctas: ctas.length ? ctas : mb.ctas,
    ctas_alt: extras.ctasAlt ?? c.ctax,
    curtos: [],
    origem: "ia",
  };
}

/** Roteiro de um produto parecido, para um produto novo. */
export function copiarRoteiro(de: RoteiroProduto, nome: string): RoteiroProduto {
  // 29: a marca de cópia é da linha de origem; quem precisa (ciclo novo) grava a sua
  const r: RoteiroProduto = { ...structuredClone(de), nome, apelido: "", origem: "similar" };
  delete r.copia_de;
  return r;
}

/** 29: curadorias anteriores para o ciclo novo, sem as cópias ("Usar a curadoria de dd/mm" grava uma cópia). */
export function anterioresSemCopias(linhas: { id: string; dia: string; copia: string | null }[]): { id: string; dia: string }[] {
  return linhas.filter((l) => !l.copia).map(({ id, dia }) => ({ id, dia }));
}
