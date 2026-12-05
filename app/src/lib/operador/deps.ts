import "server-only";
import { childLogger } from "@/lib/logger";
import { depsSessaoReais } from "@/lib/preparacao/deps";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { DepsOperador } from "./rotas";

const falhou = (error: { code?: string; message?: string } | null) => {
  if (error)
    throw Object.assign(new Error(error.message ?? "erro"), {
      code: error.code,
    });
};

/** Com o cliente de quem está logado: as funções do banco conferem que é o operador. */
export function depsOperadorReais(): DepsOperador {
  const sessao = depsSessaoReais();
  return {
    usuario: sessao.usuario,
    creatorAtual: sessao.creatorAtual,
    async liberar(videoId) {
      const sb = await criarClienteServidor();
      falhou((await sb.rpc("liberar_video", { p_video: videoId })).error);
    },
    async descartar(videoId, motivo) {
      const sb = await criarClienteServidor();
      falhou(
        (
          await sb.rpc("descartar_video", {
            p_video: videoId,
            p_motivo: motivo,
          })
        ).error,
      );
    },
    async tentar(jobId) {
      const sb = await criarClienteServidor();
      const { error } = await sb.rpc("tentar_de_novo", { p_job: jobId });
      if (error?.code === "23514" && error.message === "tem_videos")
        return "tem_videos";
      falhou(error);
      return null;
    },
    log: childLogger({ rota: "operador" }),
  };
}
