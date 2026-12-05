/** URL pública do site, sem barra no fim. Padrão: o domínio de produção. */
export function urlDoSite(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL || "https://creatorstaffy.com.br"
  ).replace(/\/+$/, "");
}
