import { describe, expect, it } from "vitest";
import { semProdutoNaLixeira } from "./lixeira";

describe("semProdutoNaLixeira (20)", () => {
  it("tira compromissos de produto na lixeira e mantém os sem produto", () => {
    const linhas = [{ id: "1", produto_id: "a" }, { id: "2", produto_id: "b" }, { id: "3", produto_id: null }];
    expect(semProdutoNaLixeira(linhas, new Set(["b"])).map((x) => x.id)).toEqual(["1", "3"]);
  });
});
