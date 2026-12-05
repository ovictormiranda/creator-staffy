// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ehDia, periodoDaVisao } from "./visao";

describe("periodoDaVisao", () => {
  it("semana vai de segunda a domingo", () =>
    expect(periodoDaVisao("semana", "2026-12-02")).toEqual({
      inicio: "2026-11-30",
      fim: "2026-12-06",
      anterior: "2026-11-25",
      proximo: "2026-12-09",
    }));
  it("mês cobre semanas inteiras", () =>
    expect(periodoDaVisao("mes", "2026-12-15")).toEqual({
      inicio: "2026-11-30",
      fim: "2027-01-03",
      anterior: "2026-11-01",
      proximo: "2027-01-01",
    }));
  it("dia", () =>
    expect(periodoDaVisao("dia", "2026-12-31").proximo).toBe("2027-01-01"));
  it("ehDia recusa lixo", () =>
    expect([
      ehDia("2026-12-02"),
      ehDia("2026-13-40x"),
      ehDia(undefined),
    ]).toEqual([true, false, false]));
});
