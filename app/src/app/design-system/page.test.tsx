import { render } from "@testing-library/react";
import * as DS from "@/design-system";
import { Mostruario } from "./mostruario";

describe("/design-system", () => {
  it("mostra uma seção por grupo e um exemplo de cada componente exportado", () => {
    const { container, getByRole } = render(<Mostruario />);
    for (const grupo of ["Ações e identificação", "Dados", "Navegação", "Formulários", "Feedback e envio", "Produção", "Placar e gamificação"]) {
      expect(getByRole("heading", { name: grupo })).toBeTruthy();
    }
    const exemplos = new Set([...container.querySelectorAll("[data-ds-example]")].map((el) => el.getAttribute("data-ds-example")));
    const faltando = Object.keys(DS).filter((nome) => nome !== "toast" && !exemplos.has(nome));
    expect(faltando).toEqual([]);
  });

  it("troca o tema e a largura da moldura", async () => {
    const { getByText, container } = render(<Mostruario />);
    getByText("Escuro").click();
    await Promise.resolve();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    getByText("iPhone").click();
    await Promise.resolve();
    expect((container.querySelector("[data-moldura]") as HTMLElement).style.width).toBe("390px");
  });
});
