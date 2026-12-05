import "server-only";
import { serverEnvParcial } from "@/lib/env.server";
import { childLogger } from "@/lib/logger";
import { curadoria, roteiroAtual } from "@/lib/preparacao/consultas";
import { depsMontagemReais, depsSessaoReais } from "@/lib/preparacao/deps";
import { juntar } from "@/lib/preparacao/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { chamarClaude } from "./claude";
import type { DepsIa } from "./rotas";

const texto = (v: unknown): string | null => {
  if (typeof v === "string") return v;
  if (
    v &&
    typeof v === "object" &&
    typeof (v as { valor?: unknown }).valor === "string"
  )
    return (v as { valor: string }).valor;
  return null;
};

export function depsIaReais(): DepsIa {
  const sessao = depsSessaoReais();
  const montagem = depsMontagemReais();
  const { ANTHROPIC_MODEL, ANTHROPIC_MODEL_ROTEIRO } = serverEnvParcial([
    "ANTHROPIC_MODEL",
    "ANTHROPIC_MODEL_ROTEIRO",
  ]);
  return {
    usuario: sessao.usuario,
    creatorAtual: sessao.creatorAtual,
    temIa: () => !!process.env.ANTHROPIC_API_KEY,
    async registrar(creatorId, tipo) {
      const supabase = await criarClienteServidor();
      const { data, error } = await supabase.rpc("registrar_pedido_ia", {
        p_creator: creatorId,
        p_tipo: tipo,
      });
      if (error) throw new Error("não deu para registrar o pedido");
      return data === true;
    },
    async sessao(id) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase
        .from("sessoes")
        .select(
          "id, creator_id, tipo, status, produto_id, config, roteiro, tempos",
        )
        .eq("id", id)
        .is("deleted_at", null)
        .maybeSingle();
      if (!data) return null;
      return {
        creatorId: data.creator_id,
        sessao: juntar(data),
        roteiro: data.produto_id
          ? ((await roteiroAtual(data.produto_id))?.conteudo ?? null)
          : null,
      };
    },
    produto: montagem.produto,
    async roteiroAtual(produtoId) {
      return (await roteiroAtual(produtoId))?.conteudo ?? null;
    },
    curadoria,
    async edicoesDaDona(creatorId) {
      const supabase = await criarClienteServidor();
      const { data: donas } = await supabase
        .from("membros")
        .select("user_id")
        .eq("creator_id", creatorId)
        .eq("papel", "dona");
      const ids = (donas ?? []).map((d) => d.user_id);
      if (!ids.length) return [];
      const { data } = await supabase
        .from("eventos")
        .select("antes, depois")
        .eq("creator_id", creatorId)
        .eq("tipo", "editar")
        .in("user_id", ids)
        .order("criado_em", { ascending: false })
        .limit(8);
      return (data ?? [])
        .map((e) => ({ antes: texto(e.antes), depois: texto(e.depois) }))
        .filter(
          (e): e is { antes: string; depois: string } =>
            !!e.antes && !!e.depois,
        )
        .reverse();
    },
    gravarRoteiro: montagem.gravarRoteiro,
    chamar: chamarClaude,
    modelos: { item: ANTHROPIC_MODEL, roteiro: ANTHROPIC_MODEL_ROTEIRO },
    log: childLogger({ rota: "api/ia" }),
  };
}
