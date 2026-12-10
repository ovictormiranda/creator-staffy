import "server-only";
import { decisoesDaConferencia, edicoesDaDona } from "@/lib/curadoria/servidor";
import { serverEnvParcial } from "@/lib/env.server";
import { chamarClaude } from "@/lib/ia/claude";
import { depsIaReais } from "@/lib/ia/deps";
import { childLogger } from "@/lib/logger";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { DepsConferir } from "./rotas";

export function depsConferirReais(): DepsConferir {
  const ia = depsIaReais();
  const { ANTHROPIC_MODEL_ROTEIRO } = serverEnvParcial(["ANTHROPIC_MODEL_ROTEIRO"]);
  return {
    usuario: ia.usuario,
    creatorAtual: ia.creatorAtual,
    temIa: ia.temIa,
    registrar: (creatorId, tipo) => ia.registrar(creatorId, tipo as never),
    async sessao(id) {
      const ctx = await ia.sessao(id);
      if (!ctx) return null;
      const nome = String(ctx.roteiro?.nome || ctx.sessao.produto_nome || "o produto");
      return { creatorId: ctx.creatorId, sessao: ctx.sessao, produto: { nome, nicho: String(ctx.roteiro?.nicho || "Moda") } };
    },
    async jeitoDela(creatorId) {
      const sb = await criarClienteServidor();
      const [edicoes, decisoes] = await Promise.all([edicoesDaDona(sb, creatorId), decisoesDaConferencia(sb, creatorId)]);
      return [...edicoes.slice(-5), ...decisoes];
    },
    chamar: chamarClaude,
    modelo: ANTHROPIC_MODEL_ROTEIRO,
    agora: () => Date.now(),
    log: childLogger({ rota: "api/ia/conferir" }),
  };
}
