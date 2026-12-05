const chamadas: { fn: string; opcoes: Record<string, unknown> }[] = [];
vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _u: string,
    _k: string,
    opcoes: Record<string, unknown>,
  ) => {
    chamadas.push({ fn: "server", opcoes });
    return { auth: { getUser: async () => ({ data: { user: null } }) } };
  },
  createBrowserClient: (
    _u: string,
    _k: string,
    opcoes: Record<string, unknown>,
  ) => {
    chamadas.push({ fn: "browser", opcoes });
    return { auth: {} };
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], set: () => {} }),
}));

describe("opções dos cookies da sessão", () => {
  beforeEach(() => {
    chamadas.length = 0;
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_teste");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://exemplo.com");
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "1x00000000000000000000AA");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("em produção: Secure, SameSite=Lax e caminho raiz, nos três clientes", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { criarClienteServidor } = await import("./server");
    const { criarClienteNavegador } = await import("./browser");
    const { atualizarSessao } = await import("./sessao");
    const { NextRequest } = await import("next/server");
    await criarClienteServidor();
    criarClienteNavegador();
    await atualizarSessao(new NextRequest("https://exemplo.com/"));
    expect(chamadas.map((c) => c.fn).sort()).toEqual([
      "browser",
      "server",
      "server",
    ]);
    for (const c of chamadas) {
      expect(c.opcoes.cookieOptions).toEqual({
        sameSite: "lax",
        secure: true,
        path: "/",
      });
    }
  });

  it("fora de produção não exige HTTPS (localhost)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { opcoesCookie } = await import("./cookies");
    expect(opcoesCookie()).toEqual({
      sameSite: "lax",
      secure: false,
      path: "/",
    });
  });
});
