import "server-only";
import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";

export type Papel = "dona" | "mentora" | "operador";
export interface MinhaCreator {
  nome: string;
  handle: string | null;
  papel: Papel;
}

/** Confere a sessão no servidor (além do proxy). Sem usuário, vai para o login. */
export async function exigirUsuario(): Promise<{ id: string }> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/entrar?volta=/app");
  return { id: data.user.id };
}

/** Creators ligadas a quem está logado. O RLS restringe; não há filtro manual. */
export async function minhasCreators(): Promise<MinhaCreator[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("membros").select("papel, creators(nome, handle)");
  if (error || !data) return [];
  return data.flatMap((m) =>
    m.creators ? [{ nome: m.creators.nome, handle: m.creators.handle, papel: m.papel as Papel }] : [],
  );
}
