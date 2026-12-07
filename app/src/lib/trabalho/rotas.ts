// 23: POST /api/trabalho/ponto — a página da gravação avisa que a dona está trabalhando (a cada minuto).
import type { Logger } from "pino";
import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import type { EtapaTrabalho } from "./blocos";

export interface DepsPonto {
  usuario(): Promise<{ id: string } | null>;
  /** true = contou (é a dona); false = não soma (operador, mentora). */
  bater(sessaoId: string, etapa: EtapaTrabalho): Promise<boolean>;
  log: Pick<Logger, "info" | "warn" | "error">;
}

const corpo = z.strictObject({ sessaoId: z.uuid(), etapa: z.enum(["curadoria", "gravacao", "revisao"]) });

export async function tratarPonto(req: Request, deps: DepsPonto): Promise<Response> {
  const lido = await lerPedidoJson(req, corpo);
  if (!lido.ok) return lido.resposta;
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const contou = await deps.bater(lido.dados.sessaoId, lido.dados.etapa);
    return json(200, { ok: true, contou });
  } catch (e) {
    deps.log.error({ evento: "ponto_erro", erro: e instanceof Error ? e.message : String(e) });
    return json(500, { erro: "interno" });
  }
}
