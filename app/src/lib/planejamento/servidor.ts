import "server-only";
import { lerTudo } from "@/lib/acervo/paginar";
import type { ResumoSessao } from "@/lib/produtos/etapas";
import { fotoDoProduto } from "@/lib/produtos/lista";
import { criarClienteServidor } from "@/lib/supabase/server";
import { montarPlanejamento, type ItemPlanejado } from "./passo";

/** 21/24: lista "O que vem a seguir" + produtos para adicionar. Quem fechou o ciclo sai da lista aqui (só quem edita). */
export async function planejamentoDaCreator(
  creatorId: string,
  resumos: ResumoSessao[],
  podeEditar: boolean,
): Promise<{ itens: ItemPlanejado[]; produtos: { id: string; nome: string }[]; porProduto: Record<string, { nome: string; foto: string | null }> }> {
  const sb = await criarClienteServidor();
  const [linhas, produtos] = await Promise.all([
    lerTudo((de, ate) => sb.from("planejamento").select("id, produto_id, sessao_id, posicao, adicionado_em").eq("creator_id", creatorId).order("posicao").order("adicionado_em").order("id").range(de, ate)),
    lerTudo((de, ate) => sb.from("produtos").select("id, nome, is_teste, dados").eq("creator_id", creatorId).is("deleted_at", null).order("nome").order("id").range(de, ate)),
  ]);
  const porProduto = Object.fromEntries(
    produtos.map((p) => {
      const dados = (p.dados as Record<string, unknown>) ?? null;
      const capa = typeof dados?.foto_video_id === "string" ? dados.foto_video_id : null;
      return [p.id, { nome: p.nome, foto: fotoDoProduto(dados, capa) }];
    }),
  );
  const { itens, concluidos } = montarPlanejamento(
    linhas.map((l) => ({ id: l.id, produtoId: l.produto_id, sessaoId: l.sessao_id, posicao: l.posicao, adicionadoEm: l.adicionado_em })),
    porProduto,
    resumos,
  );
  if (podeEditar && concluidos.length) {
    await Promise.all(concluidos.map((id) => sb.rpc("tirar_item_planejamento", { p_creator: creatorId, p_item: id })));
  }
  return { itens, produtos: produtos.filter((p) => !p.is_teste).map((p) => ({ id: p.id, nome: p.nome })), porProduto };
}
