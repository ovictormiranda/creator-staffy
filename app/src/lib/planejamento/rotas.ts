// 21: POST /api/planejamento — adicionar, remover e reordenar a lista "O que vem a seguir".
import type { Logger } from "pino";
import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";

export interface DepsPlanejamento {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{ id: string; papel: "dona" | "mentora" | "operador" } | null>;
  /** 24: acrescenta um ciclo novo de cada produto no fim (mesmo que o produto já esteja na lista); devolve quantos. */
  adicionar(creatorId: string, produtoIds: string[]): Promise<number>;
  remover(creatorId: string, itemId: string): Promise<boolean>;
  ordenar(creatorId: string, itemIds: string[]): Promise<void>;
  /** Desfazer: o item removido volta com o mesmo id e a mesma gravação. */
  voltar(creatorId: string, item: { itemId: string; produtoId: string; sessaoId: string | null }): Promise<void>;
  log: Pick<Logger, "info" | "warn" | "error">;
}

const lista = z.array(z.uuid()).min(1).max(200).refine((xs) => new Set(xs).size === xs.length, "repetido");
const corpo = z.discriminatedUnion("acao", [
  z.strictObject({ acao: z.literal("adicionar"), produtoIds: lista }),
  z.strictObject({ acao: z.literal("remover"), itemId: z.uuid() }),
  z.strictObject({ acao: z.literal("ordenar"), itemIds: lista }),
  z.strictObject({ acao: z.literal("voltar"), itemId: z.uuid(), produtoId: z.uuid(), sessaoId: z.uuid().nullable() }),
]);

export async function tratarPlanejamento(req: Request, deps: DepsPlanejamento): Promise<Response> {
  const lido = await lerPedidoJson(req, corpo);
  if (!lido.ok) return lido.resposta;
  const d = lido.dados;
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const creator = await deps.creatorAtual();
    if (!creator) return json(404, { erro: "nao_encontrado" });
    if (creator.papel === "mentora") return json(403, { erro: "sem_permissao" });
    if (d.acao === "adicionar") {
      const n = await deps.adicionar(creator.id, d.produtoIds);
      deps.log.info({ evento: "planejamento_adicionar", n });
      return json(200, { ok: true, adicionados: n });
    }
    if (d.acao === "remover") {
      await deps.remover(creator.id, d.itemId);
      return json(200, { ok: true });
    }
    if (d.acao === "voltar") {
      await deps.voltar(creator.id, { itemId: d.itemId, produtoId: d.produtoId, sessaoId: d.sessaoId });
      return json(200, { ok: true });
    }
    await deps.ordenar(creator.id, d.itemIds);
    return json(200, { ok: true });
  } catch (e) {
    deps.log.error({ evento: "planejamento_erro", acao: d.acao, erro: e instanceof Error ? e.message : String(e) });
    return json(500, { erro: "interno" });
  }
}
