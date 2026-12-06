import { describe, expect, it } from "vitest";
import { resumoEspaco } from "./resumo";

const GB = 1024 ** 3;

describe("resumoEspaco (card do Mais)", () => {
  it("devolve uso e limite", async () => {
    expect(await resumoEspaco(() => ({ usado: async () => 2 * GB, limiteBytes: 10 * GB }))).toEqual({ usadoBytes: 2 * GB, limiteBytes: 10 * GB });
  });
  it("falha ao montar (variável faltando) → null, sem derrubar a página", async () => {
    expect(await resumoEspaco(() => { throw new Error("LIMITE_ESPACO_GB ausente"); })).toBeNull();
  });
  it("falha na consulta → null", async () => {
    expect(await resumoEspaco(() => ({ usado: async () => { throw new Error("db"); }, limiteBytes: 10 * GB }))).toBeNull();
  });
  it("limite inválido → null", async () => {
    expect(await resumoEspaco(() => ({ usado: async () => 0, limiteBytes: Number.NaN }))).toBeNull();
  });
});
