import "server-only";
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
  const { data, error } = await supabase.rpc("resumo_sessoes", {
    p_creator: creatorId,
  });
  if (error) throw new Error("não deu para ler as sessões");
  return (data ?? []).map(deResumoSql);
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
  const [p, r, resumos, hoje] = await Promise.all([
    supabase
      .from("produtos")
      .select("id, nome, nicho, dados, created_at, is_teste")
      .eq("creator_id", creatorId)
      .is("deleted_at", null),
    supabase
      .from("roteiros")
      .select("produto_id")
      .eq("creator_id", creatorId)
      .is("deleted_at", null),
    resumosDaCreator(creatorId),
    consultasHoje(creatorId),
  ]);
  if (p.error || r.error) throw new Error("não deu para ler os produtos");
  const capas = Object.fromEntries(
    montarProdutos(
      hoje.produtos,
      hoje.produtos.map((x) => ({ produtoId: x.id, status: "tenho" })),
      hoje.sessoes,
      hoje.videos,
    ).map((c) => [c.id, c.fotoVideoId]),
  );
  return {
    produtos: (p.data ?? []).map((x) => ({
      id: x.id,
      nome: x.nome,
      nicho: x.nicho,
      dados: (x.dados as Record<string, unknown>) ?? null,
      criadoEm: x.created_at,
      teste: x.is_teste,
    })),
    amostras: hoje.amostras,
    roteiros: new Set(
      (r.data ?? []).map((x) => x.produto_id).filter((x): x is string => !!x),
    ),
    resumos,
    capas,
  };
}
