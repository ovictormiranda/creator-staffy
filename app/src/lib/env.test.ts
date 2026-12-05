import { EnvError } from "@/lib/env-error";
import { publicEnv, PUBLIC_ENV_KEYS } from "@/lib/env.public";
import { serverEnv, SERVER_ENV_KEYS } from "@/lib/env.server";

const servidorCompleto = {
  SUPABASE_SECRET_KEY: "srv-role-valor",
  ANTHROPIC_API_KEY: "anthropic-valor",
  R2_ACCOUNT_ID: "conta-valor",
  R2_ACCESS_KEY_ID: "acesso-valor",
  R2_SECRET_ACCESS_KEY: "segredo-valor",
  R2_BUCKET: "bucket-valor",
  RESEND_API_KEY: "resend-valor",
  TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
  OPERADOR_EMAIL: "operador@example.com",
  CRON_SECRET: "c".repeat(64),
  VAPID_PRIVATE_KEY: "vapid-privada",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: "vapid-publica",
  AVISOS_SECRET: "a".repeat(64),
};

const publicoCompleto = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "anon-valor",
  NEXT_PUBLIC_SITE_URL: "https://mirandalabs.vercel.app",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA",
};

describe("serverEnv", () => {
  it("sem variáveis lança EnvError com os nomes e sem valores", () => {
    expect(() => serverEnv({})).toThrow(EnvError);
    try {
      serverEnv({ R2_BUCKET: "bucket-valor" });
    } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toContain("ANTHROPIC_API_KEY");
      expect(msg).not.toContain("R2_BUCKET");
      expect(msg).not.toContain("bucket-valor");
    }
  });

  it("com todas definidas devolve o objeto tipado", () => {
    const env = serverEnv(servidorCompleto);
    expect(env.ANTHROPIC_API_KEY).toBe("anthropic-valor");
    expect(env.OPERADOR_EMAIL).toBe("operador@example.com");
  });
});

describe("publicEnv", () => {
  it("não expõe nenhuma chave do servidor", () => {
    const env = publicEnv(publicoCompleto);
    const chaves = Object.keys(env);
    expect(
      chaves.filter((k) => (SERVER_ENV_KEYS as readonly string[]).includes(k)),
    ).toEqual([]);
    expect(PUBLIC_ENV_KEYS.every((k) => k.startsWith("NEXT_PUBLIC_"))).toBe(
      true,
    );
  });

  it("sem a chave do site do Turnstile lança EnvError citando a chave", () => {
    const semChave: Record<string, string | undefined> = {
      ...publicoCompleto,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: undefined,
    };
    expect(() => publicEnv(semChave)).toThrow(/NEXT_PUBLIC_TURNSTILE_SITE_KEY/);
  });

  it("NEXT_PUBLIC_SITE_URL é opcional (os previews do Vercel não têm)", () => {
    const semSite: Record<string, string | undefined> = {
      ...publicoCompleto,
      NEXT_PUBLIC_SITE_URL: undefined,
    };
    expect(publicEnv(semSite).NEXT_PUBLIC_TURNSTILE_SITE_KEY).toBe(
      "1x00000000000000000000AA",
    );
  });

  it("URL do Supabase inválida lança EnvError", () => {
    expect(() =>
      publicEnv({ ...publicoCompleto, NEXT_PUBLIC_SUPABASE_URL: "nao-e-url" }),
    ).toThrow(EnvError);
  });
});

describe("nomes das chaves do Supabase", () => {
  it("usa publishable e secret, sem os nomes legados", () => {
    expect(SERVER_ENV_KEYS).toContain("SUPABASE_SECRET_KEY");
    expect(SERVER_ENV_KEYS).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(PUBLIC_ENV_KEYS).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    expect(PUBLIC_ENV_KEYS).not.toContain("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  });
});
