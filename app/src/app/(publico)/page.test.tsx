import { render } from "@testing-library/react";
import PaginaInicial from "./page";
import LayoutPublico from "./layout";

describe("página inicial", () => {
  const montar = () => render(<LayoutPublico><PaginaInicial /></LayoutPublico>);

  it("tem o título dividido em peso", () => {
    const { getByRole } = montar();
    expect(getByRole("heading", { level: 1 }).textContent).toBe("Grave uma vez, poste dezenas.");
  });

  it("mostra os 4 passos com StepBadge", () => {
    const { container } = montar();
    const passos = [...container.querySelectorAll(".cs-step")].map((el) => el.textContent);
    expect(passos).toEqual(["1", "2", "3", "4"]);
  });

  it("tem um único destaque acid, que leva ao contato", () => {
    const { container } = montar();
    const acentos = container.querySelectorAll(".cs-btn-accent");
    expect(acentos).toHaveLength(1);
    expect(acentos[0].getAttribute("href")).toBe("/contato");
  });

  it("o rodapé leva a privacidade, termos e contato", () => {
    const { getByRole } = montar();
    const rodape = getByRole("contentinfo");
    const destinos = [...rodape.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(destinos).toEqual(expect.arrayContaining(["/privacidade", "/termos", "/contato"]));
    expect(rodape.textContent).toContain("Miranda Labs");
  });
});
