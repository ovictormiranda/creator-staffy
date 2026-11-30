import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("clientes do Supabase", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllEnvs());

  it("o cliente admin exige a chave secret", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
    const { criarClienteAdmin } = await import("@/lib/supabase/admin");
    // vi.resetModules recria a classe EnvError; confere pelo nome e pela variável citada
    expect(() => criarClienteAdmin()).toThrow(/SUPABASE_SECRET_KEY/);
  });

  it("admin e servidor só rodam no servidor", () => {
    for (const arquivo of ["admin.ts", "server.ts"]) {
      const codigo = readFileSync(join(__dirname, arquivo), "utf8");
      expect(codigo.split("\n")[0]).toBe('import "server-only";');
    }
  });

  it("o cliente do navegador usa só a URL e a chave publishable", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_teste");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://exemplo.com");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "1x00000000000000000000AA");
    const { criarClienteNavegador } = await import("@/lib/supabase/browser");
    expect(criarClienteNavegador().auth).toBeDefined();
    const codigo = readFileSync(join(__dirname, "browser.ts"), "utf8");
    expect(codigo).not.toMatch(/SECRET|serverEnv/);
  });
});
