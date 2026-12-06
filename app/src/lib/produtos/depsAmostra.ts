import "server-only";
import { hojeLocal } from "@/lib/agenda/tempo";
import { childLogger } from "@/lib/logger";
import { depsMontagemReais } from "@/lib/preparacao/deps";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { DepsAmostra } from "./amostraRota";

/** Com o cliente de quem está logado: o RLS e definir_amostra decidem o acesso. */
export function depsAmostraReais(): DepsAmostra {
  const base = depsMontagemReais();
  return {
    usuario: base.usuario,
    creatorAtual: base.creatorAtual,
    async produto(id) {
      const p = await base.produto(id);
      return p ? { id: p.id } : null;
    },
    async definir(produtoId, controle, recebidoEm) {
      const supabase = await criarClienteServidor();
      const { error } = await supabase.rpc("definir_amostra", { p_produto: produtoId, p_controle: controle, p_recebido: recebidoEm });
      if (error) throw new Error(`não deu para gravar a amostra (${error.code ?? "?"})`);
    },
    async entregar(creatorId, produtoId, tipo, feitoEm) {
      const supabase = await criarClienteServidor();
      const { error } = await supabase.from("amostra_entregas").insert({ creator_id: creatorId, produto_id: produtoId, tipo, feito_em: feitoEm });
      if (error) throw new Error("não deu para gravar a entrega");
    },
    async desfazer(entregaId) {
      const supabase = await criarClienteServidor();
      const { data, error } = await supabase.from("amostra_entregas").update({ deleted_at: new Date().toISOString() }).eq("id", entregaId).is("deleted_at", null).select("id");
      if (error) throw new Error("não deu para desfazer a entrega");
      return !!data?.length;
    },
    hoje: () => hojeLocal(),
    log: childLogger({ rota: "api/produtos/amostra" }),
  };
}
