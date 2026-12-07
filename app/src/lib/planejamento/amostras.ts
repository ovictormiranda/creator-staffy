// 24: "Minhas amostras" no Estúdio — amostras em aberto, na ordem do prazo, com o passo do produto no planejamento.
import { emAberto, ordemAmostras, type AmostraComSituacao } from "@/lib/produtos/amostras";
import type { ItemPlanejado } from "./passo";

export interface ItemAmostraEstudio {
  produtoId: string;
  nome: string;
  foto: string | null;
  item: AmostraComSituacao;
  passo: { rotulo: string; href: string } | { rotulo: "Em edição" };
}

export function amostrasDoEstudio(
  porProduto: Record<string, AmostraComSituacao[]>,
  produtos: Record<string, { nome: string; foto: string | null }>,
  plano: ItemPlanejado[],
): ItemAmostraEstudio[] {
  const xs: ItemAmostraEstudio[] = [];
  for (const [produtoId, lista] of Object.entries(porProduto)) {
    const p = produtos[produtoId];
    if (!p) continue;
    // produto já no planejamento: o botão é o passo do primeiro ciclo dele; senão, uma curadoria nova (que entra na lista)
    const doPlano = plano.find((i) => i.produtoId === produtoId);
    const passo: ItemAmostraEstudio["passo"] = doPlano
      ? doPlano.passo.passo === "editando"
        ? { rotulo: "Em edição" }
        : { rotulo: doPlano.passo.rotulo, href: doPlano.passo.href }
      : { rotulo: "Fazer curadoria", href: `/app/sessao/nova?produto=${produtoId}&ciclo=novo` };
    for (const item of lista) if (item.amostra.controle !== "antigo" && emAberto(item.situacao)) xs.push({ produtoId, nome: p.nome, foto: p.foto, item, passo });
  }
  return ordemAmostras(xs.map((x) => ({ situacao: x.item.situacao, nome: x.nome }))).map((i) => xs[i]);
}
