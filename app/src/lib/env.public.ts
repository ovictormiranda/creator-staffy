import { z } from "zod";
import { EnvError } from "@/lib/env-error";

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  NEXT_PUBLIC_SITE_URL: z.url(),
});

export type PublicEnv = z.infer<typeof schema>;
export const PUBLIC_ENV_KEYS = Object.keys(schema.shape) as (keyof PublicEnv)[];

/** O Next só embute no cliente referências literais a process.env.NEXT_PUBLIC_*. */
function lerDoProcesso(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  };
}

export function publicEnv(source?: Record<string, string | undefined>): PublicEnv {
  const result = schema.safeParse(source ?? lerDoProcesso());
  if (!result.success) {
    throw new EnvError([...new Set(result.error.issues.map((i) => String(i.path[0])))]);
  }
  return result.data;
}
