import "server-only";
import { childLogger } from "@/lib/logger";
import { depsMontagemReais } from "@/lib/preparacao/deps";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { DepsPonto } from "./rotas";

export function depsPontoReais(): DepsPonto {
  return {
    usuario: depsMontagemReais().usuario,
    async bater(sessaoId, etapa) {
      const sb = await criarClienteServidor();
      const { data, error } = await sb.rpc("bater_ponto", { p_sessao: sessaoId, p_etapa: etapa });
      if (error) throw new Error(`ponto (${error.code ?? "?"})`);
      return !!data;
    },
    log: childLogger({ rota: "api/trabalho/ponto" }),
  };
}
