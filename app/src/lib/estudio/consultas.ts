import "server-only";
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
  const [p, a, s, v, j] = await Promise.all([
    supabase
      .from("produtos")
      .select("id, nome, dados")
      .eq("creator_id", creatorId)
      .is("deleted_at", null),
    supabase
      .from("amostras")
      .select("produto_id, status")
      .eq("creator_id", creatorId)
      .is("deleted_at", null),
    supabase
      .from("sessoes")
      .select(
        "id, produto_id, status, created_at, is_teste, na_lixeira_em, tipo",
      )
      .eq("creator_id", creatorId)
      .is("deleted_at", null),
    supabase
      .from("videos")
      .select(
        "id, sessao_id, status, postado_em, capa_r2_key, arquivo_apagado_em, created_at, na_lixeira_em, arquivado",
      )
      .eq("creator_id", creatorId)
      .is("deleted_at", null)
      .neq("status", "barrado"),
    supabase
      .from("jobs")
      .select("sessao_id")
      .eq("creator_id", creatorId)
      .in("status", ["na_fila", "processando"])
      .is("deleted_at", null),
  ]);
  for (const r of [p, a, s, v, j])
    if (r.error) throw new Error("não deu para ler os dados do Estúdio");
  return {
    andando: (j.data ?? []).map((x) => x.sessao_id),
    produtos: (p.data ?? []).map((x) => ({
      id: x.id,
      nome: x.nome,
      dados: (x.dados as Record<string, unknown>) ?? null,
    })),
    amostras: (a.data ?? []).map((x) => ({
      produtoId: x.produto_id,
      status: x.status,
    })),
    sessoes: (s.data ?? []).map((x) => ({
      id: x.id,
      produtoId: x.produto_id,
      status: x.status,
      criadaEm: x.created_at,
      teste: x.is_teste,
      naLixeira: !!x.na_lixeira_em,
      tipo: x.tipo,
    })),
    videos: (v.data ?? []).map((x) => ({
      id: x.id,
      sessaoId: x.sessao_id,
      status: x.status,
      postado: !!x.postado_em,
      temCapa: !!x.capa_r2_key && !x.arquivo_apagado_em,
      criadoEm: x.created_at,
      naLixeira: !!x.na_lixeira_em,
      arquivado: x.arquivado,
    })),
  };
}
