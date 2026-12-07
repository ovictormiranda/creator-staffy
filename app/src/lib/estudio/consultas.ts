import "server-only";
import { lerTudo } from "@/lib/acervo/paginar";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { ProdutoHoje, SessaoHoje, VideoHoje } from "./hoje";

/** Tudo que a tela Hoje precisa, lido em paralelo com o RLS de quem está logado. */
export async function consultasHoje(creatorId: string): Promise<{
  produtos: ProdutoHoje[];
  amostras: { produtoId: string; status: string }[];
  sessoes: SessaoHoje[];
  videos: VideoHoje[];
  /** 07h: sessões com edição na fila ou andando */
  andando: string[];
}> {
  const supabase = await criarClienteServidor();
  // 11: tudo em páginas de 1000 (o PostgREST corta acima disso)
  const [p, a, s, v, j] = await Promise.all([
    lerTudo((de, ate) => supabase.from("produtos").select("id, nome, dados").eq("creator_id", creatorId).is("deleted_at", null).order("id").range(de, ate)),
    lerTudo((de, ate) => supabase.from("amostras").select("produto_id, status").eq("creator_id", creatorId).is("deleted_at", null).order("id").range(de, ate)),
    lerTudo((de, ate) => supabase.from("sessoes").select("id, produto_id, status, created_at, is_teste, na_lixeira_em, tipo").eq("creator_id", creatorId).is("deleted_at", null).order("id").range(de, ate)),
    lerTudo((de, ate) =>
      supabase.from("videos").select("id, sessao_id, status, postado_em, capa_r2_key, arquivo_apagado_em, created_at, na_lixeira_em, arquivado").eq("creator_id", creatorId).is("deleted_at", null).neq("status", "barrado").order("id").range(de, ate),
    ),
    lerTudo((de, ate) => supabase.from("jobs").select("sessao_id").eq("creator_id", creatorId).in("status", ["na_fila", "processando"]).is("deleted_at", null).order("id").range(de, ate)),
  ]);
  // 20: gravação na lixeira leva os vídeos dela junto (somem dos contadores)
  const sessoesNoLixo = new Set(s.filter((x) => x.na_lixeira_em).map((x) => x.id));
  return {
    andando: j.map((x) => x.sessao_id),
    produtos: p.map((x) => ({ id: x.id, nome: x.nome, dados: (x.dados as Record<string, unknown>) ?? null })),
    amostras: a.map((x) => ({ produtoId: x.produto_id, status: x.status })),
    sessoes: s.map((x) => ({ id: x.id, produtoId: x.produto_id, status: x.status, criadaEm: x.created_at, teste: x.is_teste, naLixeira: !!x.na_lixeira_em, tipo: x.tipo })),
    videos: v.map((x) => ({
      id: x.id,
      sessaoId: x.sessao_id,
      status: x.status,
      postado: !!x.postado_em,
      temCapa: !!x.capa_r2_key && !x.arquivo_apagado_em,
      criadoEm: x.created_at,
      naLixeira: !!x.na_lixeira_em || sessoesNoLixo.has(x.sessao_id),
      arquivado: x.arquivado,
    })),
  };
}
