// 21: chamadas da tela para o planejamento.
export type PedidoPlanejamento =
  | { acao: "adicionar"; produtoIds: string[] }
  | { acao: "remover"; itemId: string }
  | { acao: "ordenar"; itemIds: string[] }
  | { acao: "voltar"; itemId: string; produtoId: string; sessaoId: string | null };

export async function planejar(pedido: PedidoPlanejamento): Promise<boolean> {
  try {
    const r = await fetch("/api/planejamento", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(pedido) });
    return r.ok;
  } catch {
    return false;
  }
}
