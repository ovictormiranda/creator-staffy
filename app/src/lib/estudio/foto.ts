import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";

export interface DepsFoto {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{
    id: string;
    papel: "dona" | "mentora" | "operador";
  } | null>;
  /** O vídeo é de uma sessão desse produto e tem capa (lido com o RLS). */
  capaDoProduto(
    creatorId: string,
    produtoId: string,
    videoId: string,
  ): Promise<boolean>;
  salvar(creatorId: string, produtoId: string, videoId: string): Promise<void>;
}

const esquema = z.object({ produtoId: z.uuid(), videoId: z.uuid() });

/** POST /api/produtos/foto: "Trocar foto" do card do produto escolhe a capa de um vídeo dela. */
export async function tratarFoto(
  req: Request,
  deps: DepsFoto,
): Promise<Response> {
  const lido = await lerPedidoJson(req, esquema);
  if (!lido.ok) return lido.resposta;
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const c = await deps.creatorAtual();
    if (!c) return json(404, { erro: "nao_encontrado" });
    if (c.papel === "mentora") return json(403, { erro: "sem_permissao" });
    if (
      !(await deps.capaDoProduto(
        c.id,
        lido.dados.produtoId,
        lido.dados.videoId,
      ))
    )
      return json(404, { erro: "nao_encontrado" });
    await deps.salvar(c.id, lido.dados.produtoId, lido.dados.videoId);
    return json(200, { ok: true });
  } catch {
    return json(500, { erro: "interno" });
  }
}
