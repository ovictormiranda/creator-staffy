import { render, screen } from "@testing-library/react";
import { Cabecalho } from "./Cabecalho";

it("o link de contato fica num landmark de navegação", () => {
  render(<Cabecalho />);
  const nav = screen.getByRole("navigation", { name: "Principal" });
  expect(nav.querySelector('a[href="/contato"]')).toBeTruthy();
});
