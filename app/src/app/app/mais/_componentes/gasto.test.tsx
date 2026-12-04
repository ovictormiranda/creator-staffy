import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GastoIa } from "./GastoIa";

describe("GastoIa (08c)", () => {
  it("mostra o gasto do mês e o limite", () => {
    render(<GastoIa usd={12.3} limite={55} />);
    expect(screen.getByText("IA no mês: US$ 12,30 de US$ 55,00")).toBeInTheDocument();
    expect(screen.queryByText("Passou do limite de IA do mês")).toBeNull();
  });
  it("acima do limite avisa", () => {
    render(<GastoIa usd={60} limite={55} />);
    expect(screen.getByRole("status")).toHaveTextContent("Passou do limite de IA do mês");
  });
});
