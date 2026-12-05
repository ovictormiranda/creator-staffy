import { describe, expect, it } from "vitest";
import { escolherCreator } from "./creatorAtual";

const cs = [
  { id: "a", nome: "A", handle: null, papel: "operador" as const },
  { id: "b", nome: "B", handle: null, papel: "dona" as const },
];

describe("escolherCreator", () => {
  it("usa o cookie quando a pessoa ainda é membro", () =>
    expect(escolherCreator(cs, "a")?.id).toBe("a"));
  it("ignora cookie de creator de que não é mais membro e prefere onde é dona", () =>
    expect(escolherCreator(cs, "zzz")?.id).toBe("b"));
  it("sem cookie: onde é dona; senão a primeira; sem creators: null", () => {
    expect(escolherCreator(cs, undefined)?.id).toBe("b");
    expect(escolherCreator([cs[0]], undefined)?.id).toBe("a");
    expect(escolherCreator([], "a")).toBeNull();
  });
});
