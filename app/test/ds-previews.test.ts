import { previewCases } from "./ds-previews";

it("extrai dos previews as variações de cada componente", () => {
  const botoes = previewCases("Button");
  expect(botoes.length).toBeGreaterThanOrEqual(6);
  expect(botoes).toContainEqual(expect.objectContaining({ variant: "accent", size: "auto" }));
});
