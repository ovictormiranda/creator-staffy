interface Regra {
  source: string;
  has?: { type: "host"; value: string }[];
  headers: { key: string; value: string }[];
}

const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex" }];

/** Cabeçalhos de resposta do site. A ordem importa: as regras específicas vêm depois da geral para prevalecer. */
export const CABECALHOS: Regra[] = [
  {
    source: "/:path*",
    headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    ],
  },
  {
    source: "/auth/:path*",
    headers: [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex" },
    ],
  },
  // Áreas privadas: fora do índice (o robots.txt não as bloqueia, para o buscador ver este cabeçalho).
  ...["/app", "/app/:path*", "/entrar", "/design-system", "/design-system/:path*"].map((source) => ({ source, headers: NOINDEX })),
  // O endereço antigo do Vercel serve o mesmo site: fora do índice, para não duplicar o domínio próprio.
  { source: "/:path*", has: [{ type: "host", value: "mirandalabs.vercel.app" }], headers: NOINDEX },
];
