// @vitest-environment node
import { describe, expect, it } from "vitest";
import { hojeLocal, paraUtc, partesLocais, somarDias } from "./tempo";

describe("tempo em São Paulo", () => {
  it("hoje é a data local, não a UTC", () => {
    expect(hojeLocal(new Date("2026-12-02T02:30:00Z"))).toBe("2026-12-01");
    expect(hojeLocal(new Date("2026-12-02T03:00:00Z"))).toBe("2026-12-02");
  });
  it("paraUtc e partesLocais são inversos", () => {
    const d = paraUtc("2026-12-01", "23:30");
    expect(d.toISOString()).toBe("2026-12-02T02:30:00.000Z");
    expect(partesLocais(d)).toEqual({
      dia: "2026-12-01",
      hora: "23:30",
      diaSemana: 2,
    });
  });
  it("somarDias atravessa meses e anos", () => {
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(somarDias("2026-03-01", -1)).toBe("2026-02-28");
  });
});
