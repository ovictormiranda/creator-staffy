import "server-only";
import { childLogger } from "@/lib/logger";
import { depsMontagemReais } from "@/lib/preparacao/deps";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { DepsLixeira } from "./rotas";

const motivo = (e: { message?: string; code?: string } | null) =>
  !e ? null : /edicao_andando/.test(e.message ?? "") ? "andando" : /produto_na_lixeira/.test(e.message ?? "") ? "produto_na_lixeira" : e.code === "42501" || /permiss/.test(e.message ?? "") ? "negado" : "erro";

/** Com o cliente de quem está logado: as funções do banco conferem papel, edição andando e prazo. */
export function depsLixeiraReais(): DepsLixeira {
  const base = depsMontagemReais();
  return {
    usuario: base.usuario,
    creatorAtual: base.creatorAtual,
    async excluir(tipo, id) {
      const sb = await criarClienteServidor();
      const { error } = tipo === "produto" ? await sb.rpc("excluir_produto", { p_produto: id }) : await sb.rpc("excluir_sessao", { p_sessao: id });
      const m = motivo(error);
      if (m === "erro") throw new Error(`não deu para excluir (${error?.code ?? "?"})`);
      return m === "andando" ? "andando" : m === "negado" ? "negado" : "ok";
    },
    async restaurar(tipo, id) {
      const sb = await criarClienteServidor();
      const { data, error } = await sb.rpc("restaurar", { p_tipo: tipo, p_id: id });
      const m = motivo(error);
      if (m === "erro") throw new Error(`não deu para restaurar (${error?.code ?? "?"})`);
      if (m === "produto_na_lixeira" || m === "negado") return m;
      return data ? "ok" : "nada";
    },
    log: childLogger({ rota: "api/lixeira" }),
  };
}
