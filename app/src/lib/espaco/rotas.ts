import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";

export interface BrutoLiberavel {
  id: string;
  sessaoId: string;
  produto: string;
  nome: string;
  tamanho: number;
  criadoEm: string;
}
export interface DepsEspaco {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{ id: string; papel: string } | null>;
  /** Última medição do bucket inteiro (0 se nunca mediu). */
  usado(): Promise<number>;
  limiteBytes: number;
  liberaveis(creatorId: string): Promise<BrutoLiberavel[]>;
  liberar(ids: string[]): Promise<number>;
  log: { info(o: object): void; error(o: object): void };
}

export type AcaoEspaco = "listar" | "liberar";
export const ACOES_ESPACO: readonly AcaoEspaco[] = ["listar", "liberar"];
const esquemas = {
  listar: z.strictObject({}),
  liberar: z.strictObject({ ids: z.array(z.uuid()).min(1).max(200) }),
};

/** POST /api/espaco/<acao>: a lista de Liberar espaço (todos os papéis leem) e o apagar (só a dona). */
export async function tratarEspaco(
  acao: AcaoEspaco,
  req: Request,
  deps: DepsEspaco,
): Promise<Response> {
  const lido = await lerPedidoJson(
    req,
    esquemas[acao] as z.ZodType<{ ids?: string[] }>,
  );
  if (!lido.ok) return lido.resposta;
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const creator = await deps.creatorAtual();
    if (!creator) return json(404, { erro: "nao_encontrado" });
    if (acao === "listar") {
      const [usadoBytes, brutos] = await Promise.all([
        deps.usado(),
        deps.liberaveis(creator.id),
      ]);
      return json(200, { usadoBytes, limiteBytes: deps.limiteBytes, brutos });
    }
    if (creator.papel !== "dona") return json(403, { erro: "sem_permissao" });
    const bytes = await deps.liberar(lido.dados.ids!);
    deps.log.info({
      evento: "brutos_liberados",
      quantos: lido.dados.ids!.length,
      bytes,
    });
    return json(200, { bytes });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "23514") return json(409, { erro: "regra" });
    if (code === "42501") return json(403, { erro: "sem_permissao" });
    deps.log.error({
      evento: "espaco_erro",
      acao,
      code: code ?? "desconhecido",
    });
    return json(500, { erro: "interno" });
  }
}
