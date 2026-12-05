import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import { autorizadoPeloCron } from "@/lib/lixeira/limpeza";

export type AcaoAvisos = "inscrever" | "cancelar" | "disparar";
export const ACOES_AVISOS: readonly AcaoAvisos[] = [
  "inscrever",
  "cancelar",
  "disparar",
];

export interface DepsAvisos {
  usuario(): Promise<{ id: string } | null>;
  inscrever(i: {
    endpoint: string;
    p256dh: string;
    auth: string;
    aparelho: string | null;
  }): Promise<void>;
  cancelar(endpoint: string): Promise<void>;
  disparar(): Promise<{ avisos: number; enviados: number }>;
  segredo(): string;
}

const endpoint = z
  .url()
  .max(1000)
  .refine((u) => u.startsWith("https://"));
const esquemas = {
  inscrever: z.object({
    endpoint,
    keys: z.object({
      p256dh: z.string().min(1).max(200),
      auth: z.string().min(1).max(100),
    }),
    aparelho: z.string().max(80).nullable().optional(),
  }),
  cancelar: z.object({ endpoint }),
};

/** /api/avisos/<acao>: inscrever e cancelar (do aparelho, logado); disparar (pg_cron, com segredo). */
export async function tratarAvisos(
  acao: AcaoAvisos,
  req: Request,
  deps: DepsAvisos,
): Promise<Response> {
  if (acao === "disparar") {
    if (!autorizadoPeloCron(req, deps.segredo()))
      return json(401, { erro: "nao_autorizado" });
    try {
      return json(200, await deps.disparar());
    } catch {
      return json(500, { erro: "interno" });
    }
  }
  const lido = await lerPedidoJson(
    req,
    esquemas[acao] as z.ZodType<Record<string, unknown>>,
  );
  if (!lido.ok) return lido.resposta;
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    if (acao === "inscrever") {
      const d = lido.dados as z.infer<typeof esquemas.inscrever>;
      await deps.inscrever({
        endpoint: d.endpoint,
        p256dh: d.keys.p256dh,
        auth: d.keys.auth,
        aparelho: d.aparelho ?? null,
      });
    } else {
      await deps.cancelar((lido.dados as { endpoint: string }).endpoint);
    }
    return json(200, { ok: true });
  } catch {
    return json(500, { erro: "interno" });
  }
}
