// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { autorizadoPeloCron, limparLixeira, type DepsLimpeza } from "./limpeza";

const AGORA = new Date("2026-12-31T06:17:00Z");

function montar(
  candidatos: { tabela: string; id: string; chaves: string[] }[],
  falhar: string[] = [],
) {
  const deps: DepsLimpeza = {
    candidatos: vi.fn(async () => candidatos),
    apagar: vi.fn(async (chave: string) => {
      if (falhar.includes(chave)) throw new Error("R2 DELETE 500");
    }),
    marcar: vi.fn(async () => {}),
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
  return deps;
}

describe("limparLixeira", () => {
  it("pede os itens na lixeira desde exatamente 30 dias antes", async () => {
    const deps = montar([]);
    expect(await limparLixeira(deps, AGORA)).toEqual({
      apagados: 0,
      falhas: 0,
    });
    expect(deps.candidatos).toHaveBeenCalledWith(
      new Date("2026-12-01T06:17:00Z"),
    );
  });

  it("apaga todas as chaves do item e só então marca", async () => {
    const deps = montar([
      { tabela: "videos", id: "v1", chaves: ["final/v1.mp4", "capas/v1.jpg"] },
    ]);
    expect(await limparLixeira(deps, AGORA)).toEqual({
      apagados: 1,
      falhas: 0,
    });
    expect(deps.apagar).toHaveBeenCalledWith("final/v1.mp4");
    expect(deps.apagar).toHaveBeenCalledWith("capas/v1.jpg");
    expect(deps.marcar).toHaveBeenCalledWith("videos", "v1");
  });

  it("falha num item não marca esse item e segue com os outros", async () => {
    const deps = montar(
      [
        {
          tabela: "videos",
          id: "v1",
          chaves: ["final/v1.mp4", "capas/v1.jpg"],
        },
        { tabela: "brutos", id: "b1", chaves: ["raw/b1.mov"] },
      ],
      ["capas/v1.jpg"],
    );
    expect(await limparLixeira(deps, AGORA)).toEqual({
      apagados: 1,
      falhas: 1,
    });
    expect(deps.marcar).not.toHaveBeenCalledWith("videos", "v1");
    expect(deps.marcar).toHaveBeenCalledWith("brutos", "b1");
    expect(JSON.stringify(vi.mocked(deps.log.error).mock.calls)).not.toContain(
      "capas/v1.jpg",
    );
  });
});

describe("autorizadoPeloCron", () => {
  const SEGREDO = "s".repeat(64);
  const req = (auth?: string) =>
    new Request("https://x/api/cron/limpeza", {
      headers: auth ? { authorization: auth } : {},
    });

  it("só aceita Bearer com o segredo exato", () => {
    expect(autorizadoPeloCron(req(`Bearer ${SEGREDO}`), SEGREDO)).toBe(true);
    expect(autorizadoPeloCron(req(), SEGREDO)).toBe(false);
    expect(autorizadoPeloCron(req(`Bearer ${SEGREDO}x`), SEGREDO)).toBe(false);
    expect(autorizadoPeloCron(req(SEGREDO), SEGREDO)).toBe(false);
    expect(autorizadoPeloCron(req("Bearer "), "")).toBe(false);
  });
});
