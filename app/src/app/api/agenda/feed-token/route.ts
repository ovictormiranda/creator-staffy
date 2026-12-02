import { z } from "zod";
import { creatorAtual } from "@/lib/estudio/servidor";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";

/** POST /api/agenda/feed-token: cria ou troca o link .ics de quem está logado (o antigo para de funcionar). */
export async function POST(req: Request): Promise<Response> {
  const lido = await lerPedidoJson(req, z.object({}));
  if (!lido.ok) return lido.resposta;
  const user = (await (await criarClienteServidor()).auth.getUser()).data.user;
  if (!user) return json(401, { erro: "sem_login" });
  const c = await creatorAtual();
  if (!c) return json(404, { erro: "nao_encontrado" });
  const { data, error } = await criarClienteAdmin().rpc("trocar_token_feed", { p_user: user.id, p_creator: c.id });
  if (error || !data) return json(500, { erro: "interno" });
  return json(200, { token: data });
}
