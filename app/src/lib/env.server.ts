import "server-only";
import { z } from "zod";
import { EnvError } from "@/lib/env-error";

const naoVazio = z.string().min(1);

const schema = z.object({
  SUPABASE_SECRET_KEY: naoVazio,
  ANTHROPIC_API_KEY: naoVazio,
  R2_ACCOUNT_ID: naoVazio,
  R2_ACCESS_KEY_ID: naoVazio,
  R2_SECRET_ACCESS_KEY: naoVazio,
  R2_BUCKET: naoVazio,
  RESEND_API_KEY: naoVazio,
  // Segredo do Turnstile para conferir o captcha da conferência do código (o do pedido fica no Supabase).
  TURNSTILE_SECRET_KEY: naoVazio,
  OPERADOR_EMAIL: z.email(),
  // Vercel Cron manda "Authorization: Bearer <CRON_SECRET>" para as rotinas em /api/cron.
  CRON_SECRET: z.string().min(32),
  // Avisos push (Web Push): chave privada VAPID e segredo que o pg_cron manda como Bearer.
  VAPID_PRIVATE_KEY: naoVazio,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: naoVazio,
  AVISOS_SECRET: z.string().min(32),
  // Modelos da IA (opcionais): rápido para a frase do dia e os itens do roteiro; mais forte para o roteiro inteiro.
  ANTHROPIC_MODEL: z.string().min(1).default("claude-haiku-5-5"),
  ANTHROPIC_MODEL_ROTEIRO: z.string().min(1).default("claude-sonnet-5-5"),
  // Limite do espaço no R2 em GB (o grátis é 10); o aviso sai acima de 80%.
  LIMITE_ESPACO_GB: z.coerce.number().positive().default(10),
});

export type ServerEnv = z.infer<typeof schema>;
export const SERVER_ENV_KEYS = Object.keys(schema.shape) as (keyof ServerEnv)[];

let cache: ServerEnv | undefined;

/** Valida na primeira chamada (em tempo de requisição, nunca no build). */
export function serverEnv(
  source?: Record<string, string | undefined>,
): ServerEnv {
  if (!source && cache) return cache;
  const result = schema.safeParse(source ?? process.env);
  if (!result.success) {
    throw new EnvError([
      ...new Set(result.error.issues.map((i) => String(i.path[0]))),
    ]);
  }
  if (!source) cache = result.data;
  return result.data;
}

/** Valida só as chaves pedidas (cada recurso exige o que usa, sem depender das outras). */
export function serverEnvParcial<K extends keyof ServerEnv>(
  chaves: K[],
  source: Record<string, string | undefined> = process.env,
): Pick<ServerEnv, K> {
  const mascara = Object.fromEntries(chaves.map((k) => [k, true])) as Partial<
    Record<keyof ServerEnv, true>
  >;
  const result = schema.pick(mascara).safeParse(source);
  if (!result.success) {
    throw new EnvError([
      ...new Set(result.error.issues.map((i) => String(i.path[0]))),
    ]);
  }
  return result.data as unknown as Pick<ServerEnv, K>;
}
