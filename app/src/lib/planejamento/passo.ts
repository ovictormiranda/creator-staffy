// 21: qual o próximo passo de um produto do planejamento "O que vem a seguir".
import { etapaDaSessao, type ResumoSessao } from "@/lib/produtos/etapas";

export type Passo =
  | { passo: "curadoria" | "gravar" | "enviar" | "revisar"; rotulo: string; href: string }
  | { passo: "editando"; rotulo: "Em edição" }
  | { passo: "concluido" };

/**
 * A gravação viva mais recente manda (sessões de teste não contam). Se ela é de antes de o produto entrar na lista e
 * já fechou o ciclo, começa um ciclo novo; se ainda andava, continua dela.
 */
export function passoDoPlanejamento(produtoId: string, p: { temRoteiro: boolean }, sessoes: ResumoSessao[], adicionadoEm: string): Passo {
  const desde = Date.parse(adicionadoEm);
  const ultima = sessoes.filter((s) => !s.naLixeira && !s.teste).sort((a, b) => Date.parse(b.criadaEm) - Date.parse(a.criadaEm))[0];
  const atual = ultima && (Date.parse(ultima.criadaEm) >= desde || etapaDaSessao(ultima) !== "finalizado") ? ultima : undefined;
  if (!atual) {
    return p.temRoteiro
      ? { passo: "gravar", rotulo: "Iniciar gravação", href: `/app/sessao/nova?produto=${produtoId}` }
      : { passo: "curadoria", rotulo: "Fazer curadoria", href: `/app/produtos/${produtoId}#sec-curadoria` };
  }
  const href = `/app/sessao/${atual.id}`;
  switch (etapaDaSessao(atual)) {
    case "curadoria":
      return p.temRoteiro ? { passo: "gravar", rotulo: "Iniciar gravação", href } : { passo: "curadoria", rotulo: "Continuar curadoria", href };
    case "gravacao":
      return atual.status === "bruto" ? { passo: "enviar", rotulo: "Enviar para edição", href } : { passo: "gravar", rotulo: "Continuar gravação", href };
    case "edicao":
      return { passo: "editando", rotulo: "Em edição" };
    case "revisao":
      return { passo: "revisar", rotulo: "Iniciar revisão", href };
    default:
      return { passo: "concluido" };
  }
}

export interface LinhaPlanejamento { produtoId: string; posicao: number; adicionadoEm: string }
export interface ItemPlanejado { produtoId: string; nome: string; passo: Exclude<Passo, { passo: "concluido" }> }

/** Lista na ordem gravada; produto que saiu (lixeira) some; os que fecharam o ciclo voltam em `concluidos` para sair do banco. */
export function montarPlanejamento(
  linhas: LinhaPlanejamento[],
  nomes: Record<string, string>,
  roteiros: Set<string>,
  resumos: ResumoSessao[],
): { itens: ItemPlanejado[]; concluidos: string[] } {
  const itens: ItemPlanejado[] = [];
  const concluidos: string[] = [];
  for (const l of [...linhas].sort((a, b) => a.posicao - b.posicao)) {
    const nome = nomes[l.produtoId];
    if (!nome) continue;
    const passo = passoDoPlanejamento(l.produtoId, { temRoteiro: roteiros.has(l.produtoId) }, resumos.filter((r) => r.produtoId === l.produtoId), l.adicionadoEm);
    if (passo.passo === "concluido") concluidos.push(l.produtoId);
    else itens.push({ produtoId: l.produtoId, nome, passo });
  }
  return { itens, concluidos };
}
