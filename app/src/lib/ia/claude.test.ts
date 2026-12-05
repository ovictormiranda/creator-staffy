// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { chamarClaude, opcoesDoModelo } from "./claude";

describe("opcoesDoModelo", () => {
  it("Haiku 5.x responde sem pensar antes; Sonnet 5.x só pensa entre ferramentas; os antigos não mudam", () => {
    expect(opcoesDoModelo("claude-haiku-5-5")).toEqual({
      thinking: { type: "disabled" },
    });
    expect(opcoesDoModelo("claude-sonnet-5-5")).toEqual({
      thinking: { type: "between_tools" },
    });
    expect(opcoesDoModelo("claude-haiku-4-5")).toEqual({});
    expect(opcoesDoModelo("claude-sonnet-4-5")).toEqual({});
  });
});

describe("chamarClaude", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("manda o modelo, o limite de saída e as opções do modelo; devolve o texto", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    const f = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            content: [{ type: "thinking" }, { type: "text", text: "oi" }],
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", f);
    expect(await chamarClaude("claude-haiku-5-5", "p", 1000, 900)).toBe("oi");
    const corpo = JSON.parse(
      (f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    expect(corpo).toEqual({
      model: "claude-haiku-5-5",
      max_tokens: 900,
      thinking: { type: "disabled" },
      messages: [{ role: "user", content: "p" }],
    });
  });
  it("com imagens manda o conteúdo em blocos: imagens e depois o texto (09)", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    const f = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ content: [{ type: "text", text: "ok" }] }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", f);
    await chamarClaude("claude-sonnet-5-5", "p", 1000, 900, [
      { tipo: "image/jpeg", base64: "AAA" },
    ]);
    const corpo = JSON.parse(
      (f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    expect(corpo.messages).toEqual([
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: "image/jpeg", data: "AAA" },
          },
          { type: "text", text: "p" },
        ],
      },
    ]);
  });
  it("erro HTTP leva o status e a mensagem da Anthropic (sem a chave)", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              type: "error",
              error: {
                type: "invalid_request_error",
                message: "credit balance is too low",
              },
            }),
            { status: 400 },
          ),
      ),
    );
    await expect(
      chamarClaude("claude-sonnet-5-5", "p", 1000, 900),
    ).rejects.toThrow("IA 400: credit balance is too low");
  });
});
