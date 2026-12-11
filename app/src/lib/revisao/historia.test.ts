import { describe, expect, it } from "vitest";
import { historiaDe } from "./regras";

describe("historiaDe (27)", () => {
  it("lê textos.historia quando é texto; corta em 200; senão null", () => {
    expect(historiaDe({ historia: "o gancho promete cores" })).toBe("o gancho promete cores");
    expect(historiaDe({ historia: "x".repeat(300) })).toHaveLength(200);
    expect(historiaDe({ historia: 3 })).toBeNull();
    expect(historiaDe({ historia: "  " })).toBeNull();
    expect(historiaDe(null)).toBeNull();
  });
});
