import { caminhoDeVolta } from "./volta";

it("aceita caminho interno, com query", () => {
  expect(caminhoDeVolta("/app/sessoes?x=1")).toBe("/app/sessoes?x=1");
  expect(caminhoDeVolta("/app")).toBe("/app");
});

it.each([
  null,
  undefined,
  "",
  "app",
  "//evil.com",
  "/\\evil.com",
  "https://evil.com",
  "/%2F%2Fevil.com",
  "/%5Cevil.com",
  "javascript:alert(1)",
])("recusa %s e devolve /app", (valor) => {
  expect(caminhoDeVolta(valor)).toBe("/app");
});
