// @vitest-environment node
import { describe, expect, it } from "vitest";
import { tratarFeed, type DepsFeed, type SerieFeed } from "./feed";
import { paraUtc } from "./tempo";

const serie = (id: string, extra: Partial<SerieFeed>): SerieFeed => ({
  id,
  titulo: id,
  inicio: paraUtc("2026-12-01", "07:00"),
  fim: paraUtc("2026-12-01", "08:00"),
  diaInteiro: false,
  rrule: null,
  observacao: null,
  visibilidade: "equipe",
  criadoPor: "dona",
  ...extra,
});
const deps = (
  dono: { userId: string; creatorId: string } | null,
): DepsFeed => ({
  dono: async () => dono,
  nomeCreator: async () => "Vanessa",
  series: async () => [
    serie("Treino da dona", { visibilidade: "so_eu", criadoPor: "dona" }),
    serie("Gravação", {}),
    serie("Treino do operador", { visibilidade: "so_eu", criadoPor: "oper" }),
  ],
  excecoes: async () => [],
});
const TOKEN = "a".repeat(64);

describe("tratarFeed", () => {
  it("o feed do operador não tem a rotina só-dela da dona", async () => {
    const r = await tratarFeed(
      `${TOKEN}.ics`,
      deps({ userId: "oper", creatorId: "c" }),
      new Date(),
    );
    const ics = await r.text();
    expect(r.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(ics).toContain("SUMMARY:Gravação");
    expect(ics).toContain("SUMMARY:Treino do operador");
    expect(ics).not.toContain("Treino da dona");
  });
  it("o feed da dona tem a rotina dela e não a do operador", async () => {
    const ics = await (
      await tratarFeed(
        TOKEN,
        deps({ userId: "dona", creatorId: "c" }),
        new Date(),
      )
    ).text();
    expect(ics).toContain("Treino da dona");
    expect(ics).not.toContain("Treino do operador");
  });
  it("token desconhecido ou malformado → 404, sem cache público", async () => {
    expect((await tratarFeed(TOKEN, deps(null), new Date())).status).toBe(404);
    expect(
      (
        await tratarFeed(
          "x' or 1=1",
          deps({ userId: "dona", creatorId: "c" }),
          new Date(),
        )
      ).status,
    ).toBe(404);
    const ok = await tratarFeed(
      TOKEN,
      deps({ userId: "dona", creatorId: "c" }),
      new Date(),
    );
    expect(ok.headers.get("cache-control")).toBe("private, max-age=300");
  });
});
