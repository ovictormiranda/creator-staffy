import { describe, expect, it, vi } from "vitest";
import { lerTudo } from "./paginar";

describe("lerTudo", () => {
  it("pede de 1000 em 1000 até vir uma página incompleta", async () => {
    const linhas = Array.from({ length: 2345 }, (_, i) => i);
    const buscar = vi.fn(async (de: number, ate: number) => ({
      data: linhas.slice(de, ate + 1),
      error: null,
    }));
    expect(await lerTudo(buscar)).toHaveLength(2345);
    expect(buscar.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });
  it("erro do banco vira exceção (nunca um acervo pela metade)", async () => {
    await expect(
      lerTudo(async () => ({ data: null, error: { message: "x" } })),
    ).rejects.toThrow();
  });
});
