import { esquemaCodigo, esquemaEmail, normalizarEmail } from "./esquemas";

it("normaliza o e-mail (espaços e maiúsculas)", () => {
  expect(esquemaEmail.parse(" Vanessa@Exemplo.COM ")).toBe(
    "vanessa@exemplo.com",
  );
  expect(normalizarEmail(" Vanessa@Exemplo.COM ")).toBe("vanessa@exemplo.com");
});

it("recusa e-mail inválido ou longo demais", () => {
  expect(esquemaEmail.safeParse("vanessa").success).toBe(false);
  expect(esquemaEmail.safeParse(`${"a".repeat(245)}@exemplo.com`).success).toBe(
    false,
  );
});

it("aceita o código com espaço ou traço", () => {
  expect(esquemaCodigo.parse("1234 5678")).toBe("12345678");
  expect(esquemaCodigo.parse("1234-5678")).toBe("12345678");
  expect(esquemaCodigo.parse("12345678")).toBe("12345678");
});

it.each(["123456", "1234567", "123456789", "abcdefgh", ""])(
  "recusa o código %s",
  (v) => {
    expect(esquemaCodigo.safeParse(v).success).toBe(false);
  },
);
