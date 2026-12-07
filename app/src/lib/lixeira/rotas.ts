// 20: POST /api/lixeira — excluir (para a lixeira) e restaurar produto ou gravação. O banco confere papel e prazo.
import type { Logger } from "pino";
import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";

export type TipoLixeira = "produto" | "sessao";
export interface DepsLixeira {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{ id: string; papel: "dona" | "mentora" | "operador" } | null>;
  excluir(tipo: TipoLixeira, id: string): Promise<"ok" | "andando" | "negado">;
  restaurar(tipo: TipoLixeira, id: string): Promise<"ok" | "nada" | "produto_na_lixeira" | "negado">;
  log: Pick<Logger, "info" | "warn" | "error">;
}

const corpo = z.strictObject({ acao: z.enum(["excluir", "restaurar"]), tipo: z.enum(["produto", "sessao"]), id: z.uuid() });

export async function tratarLixeira(req: Request, deps: DepsLixeira): Promise<Response> {
  const lido = await lerPedidoJson(req, corpo);
  if (!lido.ok) return lido.resposta;
  const { acao, tipo, id } = lido.dados;
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const creator = await deps.creatorAtual();
    if (!creator) return json(404, { erro: "nao_encontrado" });
    if (creator.papel === "mentora") return json(403, { erro: "sem_permissao" });
    const r = acao === "excluir" ? await deps.excluir(tipo, id) : await deps.restaurar(tipo, id);
    deps.log.info({ evento: `lixeira_${acao}`, tipo, resultado: r });
    if (r === "ok") return json(200, { ok: true });
    if (r === "andando") return json(409, { erro: "edicao_andando" });
    if (r === "produto_na_lixeira") return json(409, { erro: "produto_na_lixeira" });
    if (r === "nada") return json(404, { erro: "nao_encontrado" });
    return json(403, { erro: "sem_permissao" });
  } catch (e) {
    deps.log.error({ evento: "lixeira_erro", acao, tipo, erro: e instanceof Error ? e.message : String(e) });
    return json(500, { erro: "interno" });
  }
}
