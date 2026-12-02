import "server-only";
import { serverEnvParcial } from "@/lib/env.server";

/** Uma chamada à Messages API da Anthropic (fetch, sem SDK). Lança em erro HTTP ou tempo esgotado. */
export async function chamarClaude(modelo: string, prompt: string, limiteMs: number, maxTokens: number): Promise<string> {
  const { ANTHROPIC_API_KEY } = serverEnvParcial(["ANTHROPIC_API_KEY"]);
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: modelo, max_tokens: maxTokens, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(limiteMs),
  });
  if (!resp.ok) throw new Error(`IA ${resp.status}`);
  const corpo = (await resp.json()) as { content?: { type: string; text?: string }[] };
  return corpo.content?.find((c) => c.type === "text")?.text ?? "";
}
