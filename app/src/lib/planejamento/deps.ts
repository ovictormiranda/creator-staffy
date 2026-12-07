import "server-only";
import { childLogger } from "@/lib/logger";
import { depsMontagemReais } from "@/lib/preparacao/deps";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { DepsPlanejamento } from "./rotas";

/** Com o cliente de quem está logado: o RLS e as funções do banco conferem dona/operador. */
export function depsPlanejamentoReais(): DepsPlanejamento {
  const base = depsMontagemReais();
  return {
    usuario: base.usuario,
    creatorAtual: base.creatorAtual,
    async adicionar(creatorId, produtoIds) {
      const sb = await criarClienteServidor();
      // só produtos vivos da própria creator; cada um entra como um ciclo novo no fim
      const [{ data: vivos, error: e1 }, { data: ja, error: e2 }] = await Promise.all([
        sb.from("produtos").select("id").eq("creator_id", creatorId).is("deleted_at", null).in("id", produtoIds),
        sb.from("planejamento").select("posicao").eq("creator_id", creatorId),
      ]);
      if (e1 || e2) throw new Error(`não deu para ler o planejamento (${(e1 ?? e2)?.code ?? "?"})`);
      const validos = new Set((vivos ?? []).map((p) => p.id));
      const novos = produtoIds.filter((id) => validos.has(id));
      if (!novos.length) return 0;
      const base = Math.max(-1, ...(ja ?? []).map((p) => p.posicao)) + 1;
      const { error } = await sb.from("planejamento").insert(novos.map((produto_id, i) => ({ creator_id: creatorId, produto_id, posicao: base + i })));
      if (error) throw new Error(`não deu para adicionar (${error.code ?? "?"})`);
      return novos.length;
    },
    async remover(creatorId, itemId) {
      const sb = await criarClienteServidor();
      const { data, error } = await sb.rpc("tirar_item_planejamento", { p_creator: creatorId, p_item: itemId });
      if (error) throw new Error(`não deu para remover (${error.code ?? "?"})`);
      return !!data;
    },
    async ordenar(creatorId, itemIds) {
      const sb = await criarClienteServidor();
      const { error } = await sb.rpc("ordenar_planejamento_itens", { p_creator: creatorId, p_itens: itemIds });
      if (error) throw new Error(`não deu para ordenar (${error.code ?? "?"})`);
    },
    async voltar(creatorId, item) {
      const sb = await criarClienteServidor();
      const { error } = await sb.from("planejamento").insert({ id: item.itemId, creator_id: creatorId, produto_id: item.produtoId, sessao_id: item.sessaoId });
      if (error && error.code !== "23505") throw new Error(`não deu para devolver (${error.code ?? "?"})`);
    },
    log: childLogger({ rota: "api/planejamento" }),
  };
}
