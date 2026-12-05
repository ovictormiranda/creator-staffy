import { creatorAtual } from "@/lib/estudio/servidor";
import { tratarFoto } from "@/lib/estudio/foto";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function POST(req: Request): Promise<Response> {
  return tratarFoto(req, {
    async usuario() {
      const user = (await (await criarClienteServidor()).auth.getUser()).data
        .user;
      return user ? { id: user.id } : null;
    },
    async creatorAtual() {
      const c = await creatorAtual();
      return c ? { id: c.id, papel: c.papel } : null;
    },
    async capaDoProduto(creatorId, produtoId, videoId) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase
        .from("videos")
        .select("id, capa_r2_key, sessoes!inner(produto_id)")
        .eq("creator_id", creatorId)
        .eq("id", videoId)
        .eq("sessoes.produto_id", produtoId)
        .is("deleted_at", null)
        .maybeSingle();
      return !!data?.capa_r2_key;
    },
    async salvar(creatorId, produtoId, videoId) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase
        .from("produtos")
        .select("dados")
        .eq("creator_id", creatorId)
        .eq("id", produtoId)
        .single();
      const dados = {
        ...((data?.dados as Record<string, unknown>) ?? {}),
        foto_video_id: videoId,
      };
      const { error } = await supabase
        .from("produtos")
        .update({ dados })
        .eq("creator_id", creatorId)
        .eq("id", produtoId);
      if (error) throw new Error("não deu para salvar a foto");
    },
  });
}
