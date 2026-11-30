import { CABECALHOS } from "./cabecalhos";

const valores = (fonte: string) =>
  Object.fromEntries(CABECALHOS.find((r) => r.source === fonte)!.headers.map((h) => [h.key, h.value]));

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
  expect(valores("/auth/:path*")).toEqual({ "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" });
  const ordem = CABECALHOS.map((r) => r.source);
  expect(ordem.indexOf("/auth/:path*")).toBeGreaterThan(ordem.indexOf("/:path*"));
});

it("não indexa as áreas privadas (o noindex precisa ser visto, então elas não ficam no disallow)", () => {
  for (const fonte of ["/app/:path*", "/entrar", "/design-system/:path*", "/app", "/design-system"]) {
    expect(valores(fonte)).toEqual({ "X-Robots-Tag": "noindex" });
  }
});

it("não indexa o endereço antigo do Vercel, para não duplicar o domínio próprio", () => {
  const regra = CABECALHOS.find((r) => r.has?.some((h) => h.type === "host" && h.value === "mirandalabs.vercel.app"));
  expect(regra?.source).toBe("/:path*");
  expect(regra?.headers).toEqual([{ key: "X-Robots-Tag", value: "noindex" }]);
});
