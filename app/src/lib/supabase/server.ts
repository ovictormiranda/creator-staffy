import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env.public";
import { opcoesCookie } from "./cookies";
import type { Database } from "./database.types";

/** Cliente para Server Components, rotas e actions, com a sessão de quem está logado (o RLS vale). */
export async function criarClienteServidor() {
  // cookies() primeiro: marca a página como dinâmica antes de ler o ambiente (o build roda sem credenciais).
  const jar = await cookies();
  const env = publicEnv();
  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: opcoesCookie(),
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (lista) => {
          try {
            lista.forEach(({ name, value, options }) =>
              jar.set(name, value, options),
            );
          } catch {
            // Em Server Components os cookies são só leitura; o proxy renova a sessão.
          }
        },
      },
    },
  );
}
