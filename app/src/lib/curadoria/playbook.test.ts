import { describe, expect, it } from "vitest";
import { CLICHES, TIPOS, textoPlaybook, tipoDoPlaybook } from "./playbook";

describe("playbook (18)", () => {
  it("tem os 11 tipos da análise, do mais forte para o mais comum", () => {
    expect(TIPOS.map((t) => t.nome)).toEqual([
      "Resposta a comentário", "Comparação/dupe", "Identidade/estilo", "Unboxing/teste", "Storytelling/cena",
      "Dor/corpo específico", "Hype/viral/estoque", "Demonstração/desejo", "Âncora/choque de preço",
      "Achado/descoberta", "Quebra de objeção",
    ]);
    expect(TIPOS[0].mediana).toBe(3_100_000);
  });
  it("tipoDoPlaybook casa grafias", () => {
    expect(tipoDoPlaybook("ancora de preço")).toBe("Âncora/choque de preço");
    expect(tipoDoPlaybook("Dor")).toBe("Dor/corpo específico");
    expect(tipoDoPlaybook("  comparação / DUPE ")).toBe("Comparação/dupe");
    expect(tipoDoPlaybook("xyz")).toBe("xyz");
    expect(tipoDoPlaybook("Dupe")).toBe("Comparação/dupe");
    expect(tipoDoPlaybook("Choque de preço")).toBe("Âncora/choque de preço");
    expect(tipoDoPlaybook("Desejo")).toBe("Demonstração/desejo");
    expect(tipoDoPlaybook("Objeção")).toBe("Quebra de objeção");
    expect(tipoDoPlaybook("Preço")).toBe("Âncora/choque de preço");
  });
  it("textoPlaybook tem os 11 tipos e os clichês", () => {
    const t = textoPlaybook();
    for (const x of TIPOS) expect(t).toContain(x.nome);
    for (const c of CLICHES) expect(t).toContain(c);
    expect(t).toMatch(/\[colchetes\]/);
  });
});
