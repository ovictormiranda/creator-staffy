import "server-only";
import { lerTudo } from "@/lib/acervo/paginar";
import type { ResumoSessao } from "@/lib/produtos/etapas";
import { criarClienteServidor } from "@/lib/supabase/server";
import { montarPlanejamento, type ItemPlanejado } from "./passo";

/** 21: lista "O que vem a seguir" + produtos para adicionar. Quem fechou o ciclo sai da lista aqui (só quem pode editar). */
export async function planejamentoDaCreator(
  creatorId: string,
  resumos: ResumoSessao[],
  podeEditar: boolean,
): Promise<{ itens: ItemPlanejado[]; produtos: { id: string; nome: string }[] }> {
  const sb = await criarClienteServidor();
  const [linhas, produtos, roteiros] = await Promise.all([
    lerTudo((de, ate) => sb.from("planejamento").select("produto_id, posicao, adicionado_em").eq("creator_id", creatorId).order("posicao").order("produto_id").range(de, ate)),
    lerTudo((de, ate) => sb.from("produtos").select("id, nome, is_teste").eq("creator_id", creatorId).is("deleted_at", null).order("nome").order("id").range(de, ate)),
    lerTudo((de, ate) => sb.from("roteiros").select("produto_id").eq("creator_id", creatorId).is("deleted_at", null).order("id").range(de, ate)),
  ]);
  const nomes = Object.fromEntries(produtos.map((p) => [p.id, p.nome]));
  const { itens, concluidos } = montarPlanejamento(
    linhas.map((l) => ({ produtoId: l.produto_id, posicao: l.posicao, adicionadoEm: l.adicionado_em })),
    nomes,
    new Set(roteiros.map((r) => r.produto_id).filter((x): x is string => !!x)),
    resumos,
  );
  if (podeEditar && concluidos.length) {
    await Promise.all(concluidos.map((p) => sb.rpc("tirar_do_planejamento", { p_creator: creatorId, p_produto: p })));
  }
  return { itens, produtos: produtos.filter((p) => !p.is_teste).map((p) => ({ id: p.id, nome: p.nome })) };
}
