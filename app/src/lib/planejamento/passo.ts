// 21/24: o próximo passo de cada item do "O que vem a seguir". Cada item é um ciclo, ligado à sua gravação.
import { etapaDaSessao, type ResumoSessao } from "@/lib/produtos/etapas";

export type Passo =
  | { passo: "curadoria" | "gravar" | "enviar" | "revisar"; rotulo: string; href: string }
  | { passo: "editando"; rotulo: "Em edição" }
  | { passo: "concluido" };

/** Sem gravação viva ligada, o ciclo começa por uma curadoria nova; com gravação, segue a etapa dela. */
export function passoDoItem(produtoId: string, sessao: ResumoSessao | undefined): Passo {
  if (!sessao || sessao.naLixeira) return { passo: "curadoria", rotulo: "Fazer curadoria", href: `/app/sessao/nova?produto=${produtoId}&ciclo=novo` };
  const href = `/app/sessao/${sessao.id}`;
  switch (etapaDaSessao(sessao)) {
    case "curadoria":
      return sessao.status === "preparando" ? { passo: "curadoria", rotulo: "Continuar curadoria", href } : { passo: "gravar", rotulo: "Iniciar gravação", href };
    case "gravacao":
      return sessao.status === "bruto" ? { passo: "enviar", rotulo: "Enviar para edição", href } : { passo: "gravar", rotulo: "Continuar gravação", href };
    case "edicao":
      return { passo: "editando", rotulo: "Em edição" };
    case "revisao":
      return { passo: "revisar", rotulo: "Iniciar revisão", href };
    default:
      return { passo: "concluido" };
  }
}

export interface LinhaPlanejamento { id: string; produtoId: string; sessaoId: string | null; posicao: number; /** 29: desempate (mais antigo primeiro) */ adicionadoEm?: string }
export interface ItemPlanejado { id: string; sessaoId: string | null; produtoId: string; nome: string; foto: string | null; passo: Exclude<Passo, { passo: "concluido" }> }

/** Lista na ordem gravada; produto que saiu (lixeira) some; itens que fecharam o ciclo voltam em `concluidos`. */
export function montarPlanejamento(
  linhas: LinhaPlanejamento[],
  produtos: Record<string, { nome: string; foto: string | null }>,
  resumos: ResumoSessao[],
): { itens: ItemPlanejado[]; concluidos: string[] } {
  const porId = new Map(resumos.map((r) => [r.id, r]));
  const itens: ItemPlanejado[] = [];
  const concluidos: string[] = [];
  for (const l of [...linhas].sort((a, b) => a.posicao - b.posicao || (a.adicionadoEm ?? "").localeCompare(b.adicionadoEm ?? "") || a.id.localeCompare(b.id))) {
    const p = produtos[l.produtoId];
    if (!p) continue;
    const passo = passoDoItem(l.produtoId, l.sessaoId ? porId.get(l.sessaoId) : undefined);
    if (passo.passo === "concluido") concluidos.push(l.id);
    else itens.push({ id: l.id, sessaoId: l.sessaoId, produtoId: l.produtoId, nome: p.nome, foto: p.foto, passo });
  }
  return { itens, concluidos };
}
