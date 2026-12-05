import "server-only";
import { serverEnvParcial } from "@/lib/env.server";

/**
 * Os modelos 5.x pensam antes de responder por padrão, e o pensamento conta no max_tokens. Para respostas curtas
 * em JSON isso só gasta tempo e pode cortar o texto: o Haiku responde direto; o Sonnet só pensa entre ferramentas
 * (aqui não há ferramentas). Modelos anteriores não recebem nada.
 */
export function opcoesDoModelo(modelo: string): Record<string, unknown> {
  if (/^claude-haiku-[5-9]/.test(modelo))
    return { thinking: { type: "disabled" } };
  if (/^claude-sonnet-[5-9]/.test(modelo))
    return { thinking: { type: "between_tools" } };
  return {};
}

/** Uma chamada à Messages API da Anthropic (fetch, sem SDK). Lança em erro HTTP (com a mensagem da Anthropic) ou tempo esgotado. */
export interface ImagemIa {
  tipo: "image/jpeg";
  base64: string;
}

export async function chamarClaude(
  modelo: string,
  prompt: string,
  limiteMs: number,
  maxTokens: number,
  imagens: ImagemIa[] = [],
): Promise<string> {
  const { ANTHROPIC_API_KEY } = serverEnvParcial(["ANTHROPIC_API_KEY"]);
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: modelo,
      max_tokens: maxTokens,
      ...opcoesDoModelo(modelo),
      messages: [
        {
          role: "user",
          content: imagens.length
            ? [
                ...imagens.map((i) => ({
                  type: "image",
                  source: {
                    type: "base64",
                    media_type: i.tipo,
                    data: i.base64,
                  },
                })),
                { type: "text", text: prompt },
              ]
            : prompt,
        },
      ],
    }),
    signal: AbortSignal.timeout(limiteMs),
  });
  if (!resp.ok) {
    const erro = (await resp.json().catch(() => null)) as {
      error?: { message?: unknown };
    } | null;
    const msg =
      typeof erro?.error?.message === "string"
        ? `: ${erro.error.message.slice(0, 200)}`
        : "";
    throw new Error(`IA ${resp.status}${msg}`);
  }
  const corpo = (await resp.json()) as {
    content?: { type: string; text?: string }[];
  };
  return corpo.content?.find((c) => c.type === "text")?.text ?? "";
}
