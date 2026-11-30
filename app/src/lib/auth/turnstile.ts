import "server-only";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Confere o token do Turnstile no Cloudflare. Qualquer falha conta como recusa. */
export async function validarTurnstile(
  token: string,
  ip: string,
  segredo: string,
  buscar: (url: string, init?: RequestInit) => Promise<Response> = fetch,
): Promise<boolean> {
  const corpo = new URLSearchParams({ secret: segredo, response: token });
  if (ip !== "desconhecido") corpo.set("remoteip", ip);
  try {
    const r = await buscar(SITEVERIFY, { method: "POST", body: corpo });
    if (!r.ok) return false;
    const dados = (await r.json()) as { success?: unknown };
    return dados.success === true;
  } catch {
    return false;
  }
}
