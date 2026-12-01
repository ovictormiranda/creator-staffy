// @vitest-environment node
const jar = { getAll: vi.fn(() => []), set: vi.fn() };
vi.mock("next/headers", () => ({ cookies: async () => jar }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_u: string, _k: string, o: { cookies: { setAll(l: { name: string; value: string; options: object }[]): void }; cookieOptions: object }) => ({
    auth: {
      verifyOtp: async () => {
        o.cookies.setAll([{ name: "sb-x-auth-token", value: "sessao", options: { ...o.cookieOptions, maxAge: 34560000 } }]);
        return { error: null };
      },
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({ criarClienteAdmin: () => ({ rpc: async () => ({ data: true, error: null }) }) }));
vi.mock("@/lib/auth/turnstile", () => ({ validarTurnstile: async () => true }));

import { POST } from "./route";

it("código certo grava a sessão por Set-Cookie do servidor, com validade longa e Secure", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "pub");
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "k");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sec");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "ts");
  const r = await POST(
    new Request("https://creatorstaffy.com.br/entrar/verificar", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://creatorstaffy.com.br" },
      body: JSON.stringify({ email: "vanessa@x.com", codigo: "12345678", captchaToken: "tok" }),
    }),
  );
  expect(r.status).toBe(200);
  expect(jar.set).toHaveBeenCalledWith("sb-x-auth-token", "sessao", expect.objectContaining({ secure: true, sameSite: "lax", maxAge: 34560000 }));
  vi.unstubAllEnvs();
});
