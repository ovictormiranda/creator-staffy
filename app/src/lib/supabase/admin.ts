import "server-only";
import { createClient } from "@supabase/supabase-js";
import { serverEnvParcial } from "@/lib/env.server";
import type { Database } from "./database.types";

/**
 * Cliente com a chave secret: passa por cima do RLS. Use só em rotas de servidor que precisam
 * (convites, tarefas administrativas), nunca para dados pedidos pela creator.
 */
export function criarClienteAdmin() {
  const { SUPABASE_SECRET_KEY } = serverEnvParcial(["SUPABASE_SECRET_KEY"]);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL ausente");
  return createClient<Database>(url, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
