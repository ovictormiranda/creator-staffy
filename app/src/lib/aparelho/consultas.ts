import "server-only";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";
import { maisRecentes, type TesteListado } from "./lista";

/** Testes da creator (o RLS só devolve todos para o operador), com o e-mail de cada pessoa. */
export async function testesDaCreator(
  creatorId: string,
): Promise<TesteListado[]> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("testes_aparelho")
    .select("user_id, aparelho_id, aparelho, criado_em, resultado")
    .eq("creator_id", creatorId)
    .order("criado_em", { ascending: false })
    .limit(200);
  if (!data?.length) return [];
  const admin = criarClienteAdmin();
  const ids = [...new Set(data.map((l) => l.user_id))];
  const emails = new Map(
    await Promise.all(
      ids.map(
        async (id) =>
          [
            id,
            (await admin.auth.admin.getUserById(id)).data.user?.email ??
              "alguém",
          ] as const,
      ),
    ),
  );
  return maisRecentes(data, (id) => emails.get(id) ?? "alguém");
}
