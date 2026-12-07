import "server-only";
import { serverEnvParcial } from "@/lib/env.server";
import { childLogger } from "@/lib/logger";
import { curadoria, roteiroAtual } from "@/lib/preparacao/consultas";
import { depsMontagemReais, depsSessaoReais } from "@/lib/preparacao/deps";
import { juntar } from "@/lib/preparacao/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { edicoesDaDona, historicoDaCreator, historicoDoProduto } from "@/lib/curadoria/servidor";
import { chamarClaude } from "./claude";
import type { DepsIa } from "./rotas";


export function depsIaReais(): DepsIa {
  const sessao = depsSessaoReais();
  const montagem = depsMontagemReais();
  const { ANTHROPIC_MODEL, ANTHROPIC_MODEL_ROTEIRO } = serverEnvParcial(["ANTHROPIC_MODEL", "ANTHROPIC_MODEL_ROTEIRO"]);
  return {
    usuario: sessao.usuario,
    creatorAtual: sessao.creatorAtual,
    temIa: () => !!process.env.ANTHROPIC_API_KEY,
    async registrar(creatorId, tipo) {
      const supabase = await criarClienteServidor();
      const { data, error } = await supabase.rpc("registrar_pedido_ia", { p_creator: creatorId, p_tipo: tipo });
      if (error) throw new Error("não deu para registrar o pedido");
      return data === true;
    },
    async sessao(id) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase.from("sessoes").select("id, creator_id, tipo, status, produto_id, config, roteiro, tempos").eq("id", id).is("deleted_at", null).maybeSingle();
      if (!data) return null;
      return { creatorId: data.creator_id, sessao: juntar(data), roteiro: data.produto_id ? ((await roteiroAtual(data.produto_id))?.conteudo ?? null) : null };
    },
    produto: montagem.produto,
    async roteiroAtual(produtoId) {
      return (await roteiroAtual(produtoId))?.conteudo ?? null;
    },
    curadoria,
    async edicoesDaDona(creatorId) {
      return edicoesDaDona(await criarClienteServidor(), creatorId);
    },
    async historicoDoProduto(creatorId, produtoId) {
      return historicoDoProduto(await criarClienteServidor(), creatorId, produtoId);
    },
    async historico(creatorId, exceto) {
      return historicoDaCreator(await criarClienteServidor(), creatorId, exceto);
    },
    gravarRoteiro: montagem.gravarRoteiro,
    chamar: chamarClaude,
    modelos: { item: ANTHROPIC_MODEL, roteiro: ANTHROPIC_MODEL_ROTEIRO },
    log: childLogger({ rota: "api/ia" }),
  };
}
