import "server-only";
import { lerTudo } from "@/lib/acervo/paginar";
import { consultasHoje } from "@/lib/estudio/consultas";
import { montarProdutos } from "@/lib/estudio/hoje";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { ResumoSessao } from "./etapas";
import type { ProdutoBase } from "./lista";

type LinhaResumo = {
  id: string;
  produto_id: string | null;
  status: string;
  criada_em: string;
  teste: boolean;
  na_lixeira: boolean;
  tipo: string;
  andando: boolean;
  total: number;
  pendentes: number;
  aprovados: number;
  postados: number;
  ganchos: number;
  ganchos_feitos: number;
};
export const deResumoSql = (r: LinhaResumo): ResumoSessao => ({
  id: r.id,
  produtoId: r.produto_id,
  status: r.status,
  criadaEm: r.criada_em,
  teste: r.teste,
  naLixeira: r.na_lixeira,
  tipo: r.tipo,
  andando: r.andando,
  total: r.total,
  pendentes: r.pendentes,
  aprovados: r.aprovados,
  postados: r.postados,
  ganchos: r.ganchos,
  ganchosFeitos: r.ganchos_feitos,
});

/** Resumo de todas as sessões da creator (RLS de quem pede). */
export async function resumosDaCreator(
  creatorId: string,
): Promise<ResumoSessao[]> {
  const supabase = await criarClienteServidor();
  // 11: em páginas de 1000 (o PostgREST corta acima disso)
  const linhas = await lerTudo((de, ate) => supabase.rpc("resumo_sessoes", { p_creator: creatorId }).order("id").range(de, ate));
  return linhas.map(deResumoSql);
}

/** Tudo que a aba Produtos precisa, com o RLS de quem está logado. */
export async function consultasProdutos(creatorId: string): Promise<{
  produtos: ProdutoBase[];
  amostras: { produtoId: string; status: string }[];
  roteiros: Set<string>;
  resumos: ResumoSessao[];
  capas: Record<string, string | null>;
}> {
  const supabase = await criarClienteServidor();
  const [produtos, roteiros, resumos, hoje] = await Promise.all([
    lerTudo((de, ate) => supabase.from("produtos").select("id, nome, nicho, dados, created_at, is_teste").eq("creator_id", creatorId).is("deleted_at", null).order("id").range(de, ate)),
    lerTudo((de, ate) => supabase.from("roteiros").select("produto_id").eq("creator_id", creatorId).is("deleted_at", null).order("id").range(de, ate)),
    resumosDaCreator(creatorId),
    consultasHoje(creatorId),
  ]);
  const capas = Object.fromEntries(
    montarProdutos(
      hoje.produtos,
      hoje.produtos.map((x) => ({ produtoId: x.id, status: "tenho" })),
      hoje.sessoes,
      hoje.videos,
    ).map((c) => [c.id, c.fotoVideoId]),
  );
  return {
    produtos: produtos.map((x) => ({
      id: x.id,
      nome: x.nome,
      nicho: x.nicho,
      dados: (x.dados as Record<string, unknown>) ?? null,
      criadoEm: x.created_at,
      teste: x.is_teste,
    })),
    amostras: hoje.amostras,
    roteiros: new Set(
      roteiros.map((x) => x.produto_id).filter((x): x is string => !!x),
    ),
    resumos,
    capas,
  };
}
