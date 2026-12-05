import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/env.public";
import { opcoesCookie } from "./cookies";
import type { Database } from "./database.types";

/** Cliente para componentes do navegador: só a URL e a chave publishable (o RLS protege os dados). */
export function criarClienteNavegador() {
  const env = publicEnv();
  return createBrowserClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: opcoesCookie(),
    },
  );
}
