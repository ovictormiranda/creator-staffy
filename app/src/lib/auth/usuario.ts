import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { criarClienteServidor } from "@/lib/supabase/server";

export type Papel = "dona" | "mentora" | "operador";
export interface MinhaCreator {
  id: string;
  nome: string;
  handle: string | null;
  papel: Papel;
}

/** Quem está logado, buscado uma vez por pedido (o layout e a página compartilham). */
const usuarioAtual = cache(async () => {
  const supabase = await criarClienteServidor();
  return (await supabase.auth.getUser()).data.user;
});

/** Confere a sessão no servidor (além do proxy). Sem usuário, vai para o login. */
export async function exigirUsuario(): Promise<{ id: string; email: string }> {
  const user = await usuarioAtual();
  if (!user) redirect("/entrar?volta=/app");
  return { id: user.id, email: user.email ?? "" };
}

/** Creators ligadas a quem está logado. O RLS restringe; não há filtro manual. */
export async function minhasCreators(): Promise<MinhaCreator[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("membros")
    .select("papel, creators(id, nome, handle)");
  if (error || !data) return [];
  return data.flatMap((m) =>
    m.creators
      ? [
          {
            id: m.creators.id,
            nome: m.creators.nome,
            handle: m.creators.handle,
            papel: m.papel as Papel,
          },
        ]
      : [],
  );
}
