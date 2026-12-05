import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import { rotuloDoAparelho } from "./capacidades";
import { esquemaResultado as resultado } from "./esquema";
import type { Resultado } from "./tipos";

export const LIMITE_CORPO = 16 * 1024;

export interface DepsAparelho {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{ id: string; papel: string } | null>;
  salvar(t: {
    creatorId: string;
    aparelhoId: string;
    aparelho: string;
    resultado: Resultado;
  }): Promise<string>;
  log: { info(o: object): void; error(o: object): void };
}

export type AcaoAparelho = "salvar";
export const ACOES_APARELHO: readonly AcaoAparelho[] = ["salvar"];

const esquemas = {
  salvar: z.strictObject({ aparelhoId: z.string().min(1).max(64), resultado }),
};

/** POST /api/aparelho/salvar: guarda o teste do aparelho de quem está logado, na creator em uso (qualquer papel). */
export async function tratarAparelho(
  acao: AcaoAparelho,
  req: Request,
  deps: DepsAparelho,
): Promise<Response> {
  if (Number(req.headers.get("content-length") ?? 0) > LIMITE_CORPO)
    return json(413, { erro: "grande_demais" });
  const lido = await lerPedidoJson(req, esquemas[acao]);
  if (!lido.ok) return lido.resposta;
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const creator = await deps.creatorAtual();
    if (!creator) return json(404, { erro: "nao_encontrado" });
    const { aparelhoId, resultado: r } = lido.dados;
    const id = await deps.salvar({
      creatorId: creator.id,
      aparelhoId,
      aparelho: rotuloDoAparelho(r.ambiente.ua, r.ambiente.standalone),
      resultado: r as Resultado,
    });
    deps.log.info({ evento: "aparelho_testado" });
    return json(200, { id });
  } catch (e) {
    deps.log.error({
      evento: "aparelho_erro",
      erro: (e as { code?: string }).code ?? "desconhecido",
    });
    return json(500, { erro: "interno" });
  }
}
