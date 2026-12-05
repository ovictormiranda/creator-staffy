interface Regra {
  source: string;
  has?: { type: "host"; value: string }[];
  headers: { key: string; value: string }[];
}

const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex" }];

export type { Regra };

/** CSP da tela de login: só o próprio site, o Supabase do ambiente e o Turnstile do Cloudflare. */
function cspDoLogin(supabaseUrl: string): string {
  const supabase = supabaseUrl ? ` ${new URL(supabaseUrl).origin}` : "";
  return [
    "default-src 'self'",
    // 'unsafe-inline': o Next injeta scripts inline; sem nonce por enquanto.
    "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
    "frame-src https://challenges.cloudflare.com",
    `connect-src 'self'${supabase}`,
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

/** Cabeçalhos de resposta do site. A ordem importa: as regras específicas vêm depois da geral para prevalecer. */
export function montarCabecalhos(supabaseUrl: string): Regra[] {
  const login = [
    ...NOINDEX,
    { key: "Content-Security-Policy", value: cspDoLogin(supabaseUrl) },
  ];
  return [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
          key: "Permissions-Policy",
          value: "camera=(), microphone=(), geolocation=()",
        },
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains",
        },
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
    ...["/design-system", "/design-system/:path*"].map((source) => ({
      source,
      headers: NOINDEX,
    })),
    // Dentro do app a câmera e o microfone ficam liberados para o próprio site (teste do aparelho, gravação).
    ...["/app", "/app/:path*"].map((source) => ({
      source,
      headers: [
        ...NOINDEX,
        {
          key: "Permissions-Policy",
          value: "camera=(self), microphone=(self), geolocation=()",
        },
      ],
    })),
    // Login: fora do índice e com CSP.
    ...["/entrar", "/entrar/:path*"].map((source) => ({
      source,
      headers: login,
    })),
    // O endereço antigo do Vercel serve o mesmo site: fora do índice, para não duplicar o domínio próprio.
    {
      source: "/:path*",
      has: [{ type: "host", value: "mirandalabs.vercel.app" }],
      headers: NOINDEX,
    },
  ];
}
