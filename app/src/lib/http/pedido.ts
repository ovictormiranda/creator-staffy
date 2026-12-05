import type { z } from "zod";

export const json = (status: number, corpo: unknown) =>
  Response.json(corpo, { status });

export type PedidoLido<T> =
  { ok: true; dados: T } | { ok: false; resposta: Response };

/**
 * Confere um POST das rotas do app: só do próprio site (Origin igual), só JSON e só no formato esperado.
 * Barra CSRF por formulário de outro site e corpo fora do esquema antes de qualquer acesso a banco ou R2.
 */
export async function lerPedidoJson<T>(
  req: Request,
  esquema: z.ZodType<T>,
): Promise<PedidoLido<T>> {
  const origem = req.headers.get("origin");
  if (!origem || origem !== new URL(req.url).origin)
    return { ok: false, resposta: json(403, { erro: "origem" }) };
  if (
    !req.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  ) {
    return { ok: false, resposta: json(415, { erro: "formato" }) };
  }
  try {
    const lido = esquema.safeParse(await req.json());
    if (lido.success) return { ok: true, dados: lido.data };
  } catch {
    // JSON quebrado cai no mesmo erro do esquema.
  }
  return { ok: false, resposta: json(400, { erro: "dados_invalidos" }) };
}
