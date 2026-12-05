import "server-only";
import { childLogger } from "@/lib/logger";
import { creatorAtual } from "@/lib/estudio/servidor";
import type { Json } from "@/lib/supabase/database.types";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { DepsAparelho } from "./rotas";

/** Com o cliente de quem está logado: o RLS só deixa gravar o próprio teste numa creator de que é membro. */
export function depsAparelhoReais(): DepsAparelho {
  return {
    async usuario() {
      const supabase = await criarClienteServidor();
      const user = (await supabase.auth.getUser()).data.user;
      return user ? { id: user.id } : null;
    },
    async creatorAtual() {
      const c = await creatorAtual();
      return c ? { id: c.id, papel: c.papel } : null;
    },
    async salvar(t) {
      const supabase = await criarClienteServidor();
      const { data, error } = await supabase
        .from("testes_aparelho")
        .insert({
          creator_id: t.creatorId,
          aparelho_id: t.aparelhoId,
          aparelho: t.aparelho,
          resultado: t.resultado as unknown as Json,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    log: childLogger({ rota: "api/aparelho" }),
  };
}
