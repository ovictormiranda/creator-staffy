import { lit } from "./sql.ts";

it("lit: textos difíceis, números, booleanos, nulo e objetos", () => {
  expect(lit(null)).toBe("NULL");
  expect(lit(undefined)).toBe("NULL");
  expect(lit(3.5)).toBe("3.5");
  expect(lit(true)).toBe("TRUE");
  expect(lit("d'água")).toBe("'d''água'");
  expect(lit({ a: "x'y" })).toBe(`'{"a":"x''y"}'`);
  expect(() => lit(Number.NaN)).toThrow();
  expect(() => lit("a\u0000b")).toThrow(/nulo/);
});

it("o SQL gerado não para por tempo limite da sessão", async () => {
  const { gerarSql } = await import("./sql.ts");
  const { TABELAS } = await import("./transformar.ts");
  const vazio = Object.fromEntries(TABELAS.map((t) => [t, []]));
  const s = gerarSql({ linhas: vazio as never, esperado: {} as never }, { handle: "h", rodada: "r" });
  expect(s).toMatch(/BEGIN;\s*SET LOCAL statement_timeout = '15min';/);
});
