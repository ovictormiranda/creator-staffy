// Roteiro do produto (roteiros.conteudo, formato do protótipo).
import type { RoteiroProduto } from "./tipos";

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
