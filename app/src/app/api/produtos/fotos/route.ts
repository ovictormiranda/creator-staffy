import { creatorAtual } from "@/lib/estudio/servidor";
import { childLogger } from "@/lib/logger";
import { tratarFotoProduto } from "@/lib/produtos/fotos";
import { r2DoAmbiente } from "@/lib/r2/servidor";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

export async function POST(req: Request): Promise<Response> {
  return tratarFotoProduto(req, {
    async usuario() {
      const user = (await (await criarClienteServidor()).auth.getUser()).data
        .user;
      return user ? { id: user.id } : null;
    },
    async creatorAtual() {
      const c = await creatorAtual();
      return c ? { id: c.id, papel: c.papel } : null;
    },
    async produto(id) {
      const { data } = await (
        await criarClienteServidor()
      )
        .from("produtos")
        .select("id, dados")
        .eq("id", id)
        .is("deleted_at", null)
        .maybeSingle();
      return data
        ? {
            id: data.id,
            dados: (data.dados as Record<string, unknown>) ?? null,
          }
        : null;
    },
    async salvarFotos(creatorId, produtoId, fotos) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase
        .from("produtos")
        .select("dados")
        .eq("creator_id", creatorId)
        .eq("id", produtoId)
        .single();
      const dados = {
        ...((data?.dados as Record<string, unknown>) ?? {}),
        fotos,
      };
      const { error } = await supabase
        .from("produtos")
        .update({ dados: dados as unknown as Json })
        .eq("creator_id", creatorId)
        .eq("id", produtoId);
      if (error) throw new Error("não deu para guardar a foto");
    },
    novoId: () => crypto.randomUUID(),
    get r2() {
      return r2DoAmbiente();
    },
    log: childLogger({ rota: "api/produtos/fotos" }),
  });
}
