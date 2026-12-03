import { connection } from "next/server";
import { serverEnvParcial } from "@/lib/env.server";
import { depsEspacoRotina } from "@/lib/espaco/deps";
import { avisarEspaco, medirEspaco } from "@/lib/espaco/medir";
import { json } from "@/lib/http/pedido";
import { autorizadoPeloCron, limparLixeira } from "@/lib/lixeira/limpeza";
import { childLogger } from "@/lib/logger";
import { r2DoAmbiente } from "@/lib/r2/servidor";
import { criarClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 300;

export async function GET(req: Request): Promise<Response> {
  await connection(); // sempre no pedido, nunca no build
  const log = childLogger({ rota: "api/cron/limpeza" });
  let segredo = "";
  try {
    segredo = serverEnvParcial(["CRON_SECRET"]).CRON_SECRET;
  } catch {
    log.error({ evento: "lixeira_sem_segredo" });
  }
  if (!autorizadoPeloCron(req, segredo)) return json(401, { erro: "nao_autorizado" });
  try {
    const admin = criarClienteAdmin();
    const r2 = r2DoAmbiente();
    const resultado = await limparLixeira(
      {
        async candidatos(antes) {
          const { data, error } = await admin.rpc("arquivos_para_apagar", { p_antes: antes.toISOString() });
          if (error) throw new Error("não deu para listar a lixeira");
          return data ?? [];
        },
        apagar: (chave) => r2.apagar(chave),
        async marcar(tabela, id) {
          const { error } = await admin.rpc("marcar_arquivo_apagado", { p_tabela: tabela, p_id: id });
          if (error) throw new Error("não deu para marcar");
        },
        log,
      },
      new Date(),
    );
    // Medição do espaço e aviso para liberar brutos: falha aqui não desfaz a limpeza.
    let espaco: { total: number; avisadas: number } | null = null;
    try {
      const d = depsEspacoRotina(r2, log);
      const agora = new Date();
      const { total } = await medirEspaco(d, agora);
      espaco = { total, avisadas: await avisarEspaco(d, agora, total) };
    } catch (e) {
      log.error({ evento: "espaco_falha", tipo: e instanceof Error ? e.name : typeof e });
    }
    return json(200, { ...resultado, espaco });
  } catch (e) {
    log.error({ evento: "lixeira_falha_geral", tipo: e instanceof Error ? e.name : typeof e });
    return json(500, { erro: "interno" });
  }
}
