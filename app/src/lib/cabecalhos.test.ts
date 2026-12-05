import { montarCabecalhos } from "./cabecalhos";

const CABECALHOS = montarCabecalhos("https://x.supabase.co");

const valores = (fonte: string) =>
  Object.fromEntries(
    CABECALHOS.find((r) => r.source === fonte)!.headers.map((h) => [
      h.key,
      h.value,
    ]),
  );

it("aplica os cabeçalhos de segurança em todas as rotas", () => {
  expect(valores("/:path*")).toEqual({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  });
});

it("em /auth não vaza referrer e não indexa, e essa regra vem depois da geral", () => {
  expect(valores("/auth/:path*")).toEqual({
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex",
  });
  const ordem = CABECALHOS.map((r) => r.source);
  expect(ordem.indexOf("/auth/:path*")).toBeGreaterThan(
    ordem.indexOf("/:path*"),
  );
});

it("não indexa as áreas privadas (o noindex precisa ser visto, então elas não ficam no disallow)", () => {
  for (const fonte of ["/design-system/:path*", "/design-system"]) {
    expect(valores(fonte)).toEqual({ "X-Robots-Tag": "noindex" });
  }
  for (const fonte of ["/entrar", "/entrar/:path*"]) {
    expect(valores(fonte)["X-Robots-Tag"]).toBe("noindex");
  }
});

it("não indexa o endereço antigo do Vercel, para não duplicar o domínio próprio", () => {
  const regra = CABECALHOS.find((r) =>
    r.has?.some(
      (h) => h.type === "host" && h.value === "mirandalabs.vercel.app",
    ),
  );
  expect(regra?.source).toBe("/:path*");
  expect(regra?.headers).toEqual([{ key: "X-Robots-Tag", value: "noindex" }]);
});

it("a tela de login tem CSP que só libera o site, o Supabase do ambiente e o Turnstile", () => {
  for (const fonte of ["/entrar", "/entrar/:path*"]) {
    const csp = valores(fonte)["Content-Security-Policy"];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain(
      "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
    );
    expect(csp).toContain("frame-src https://challenges.cloudflare.com");
    expect(csp).toContain("connect-src 'self' https://x.supabase.co");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("base-uri 'self'");
  }
});

it("sem URL do Supabase no build, a CSP só libera o próprio site", () => {
  const regra = montarCabecalhos("").find((r) => r.source === "/entrar")!;
  const csp = regra.headers.find(
    (h) => h.key === "Content-Security-Policy",
  )!.value;
  expect(csp).toContain("connect-src 'self';");
});

it("libera câmera e microfone só dentro do app (teste do aparelho e gravação), depois da regra geral", () => {
  for (const fonte of ["/app", "/app/:path*"]) {
    expect(valores(fonte)).toEqual({
      "X-Robots-Tag": "noindex",
      "Permissions-Policy": "camera=(self), microphone=(self), geolocation=()",
    });
  }
  const ordem = CABECALHOS.map((r) => r.source);
  expect(ordem.indexOf("/app/:path*")).toBeGreaterThan(
    ordem.indexOf("/:path*"),
  );
  expect(valores("/:path*")["Permissions-Policy"]).toBe(
    "camera=(), microphone=(), geolocation=()",
  );
});
