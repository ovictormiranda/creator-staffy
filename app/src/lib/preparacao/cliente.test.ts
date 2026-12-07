import { describe, expect, it } from "vitest";
import { curadoriaParaCliente } from "./cliente";

describe("curadoriaParaCliente (18, I5)", () => {
  it("não manda o banco de ganchos para o celular", () => {
    const c = curadoriaParaCliente({ exemplos: [{ t: "a", g: "b" }], exemplosDeTodos: [{ t: "a", g: "c" }], modulosBase: ["m"], templates: [], ctax: ["x"], formatos: {} });
    expect(c.exemplos).toEqual([]);
    expect(c.exemplosDeTodos).toEqual([]);
    expect(c.ctax).toEqual(["x"]);
    expect(c.modulosBase).toEqual(["m"]);
  });
});
