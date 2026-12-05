import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";

/** 08b: o que o operador faz quando a edição pede ajuda — liberar um barrado, descartar um vídeo, tentar de novo. */
export interface DepsOperador {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{ id: string; papel: string } | null>;
  liberar(videoId: string): Promise<void>;
  descartar(videoId: string, motivo: string | null): Promise<void>;
  /** null = voltou para a fila; "tem_videos" = a edição já tem vídeo na revisão dela (o caminho é Editar de novo). */
  tentar(jobId: string): Promise<null | "tem_videos">;
  log: { info(o: object): void };
}

export type AcaoOperador = "liberar" | "descartar" | "tentar";
export const ACOES_OPERADOR: readonly AcaoOperador[] = [
  "liberar",
  "descartar",
  "tentar",
];

const id = z.uuid();
const esquemas = {
  liberar: z.object({ videoId: id }),
  descartar: z.object({
    videoId: id,
    motivo: z.string().trim().max(300).optional(),
  }),
  tentar: z.object({ jobId: id }),
} satisfies Record<AcaoOperador, z.ZodType>;

export async function tratarOperador(
  acao: AcaoOperador,
  req: Request,
  deps: DepsOperador,
): Promise<Response> {
  const lido = await lerPedidoJson(
    req,
    esquemas[acao] as z.ZodType<Record<string, unknown>>,
  );
  if (!lido.ok) return lido.resposta;
  if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
  const creator = await deps.creatorAtual();
  if (!creator) return json(404, { erro: "nao_encontrado" });
  if (creator.papel !== "operador") return json(403, { erro: "so_o_operador" });
  if (acao === "liberar") {
    await deps.liberar((lido.dados as { videoId: string }).videoId);
  } else if (acao === "descartar") {
    const d = lido.dados as { videoId: string; motivo?: string };
    await deps.descartar(d.videoId, d.motivo || null);
  } else {
    const r = await deps.tentar((lido.dados as { jobId: string }).jobId);
    if (r) return json(409, { erro: r });
  }
  deps.log.info({ evento: `operador_${acao}` });
  return json(200, { ok: true });
}
