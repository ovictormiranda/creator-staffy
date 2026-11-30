import { render } from "@testing-library/react";
import Contato from "./page";

it("oferece o e-mail como link mailto e como texto para copiar", () => {
  const { getByRole, container } = render(<Contato />);
  expect(getByRole("heading", { level: 1 }).textContent).toBe("Fale com a gente");
  const links = [...container.querySelectorAll('a[href="mailto:suporte@creatorstaffy.com.br"]')];
  expect(links.length).toBeGreaterThan(0);
  expect(container.textContent).toContain("suporte@creatorstaffy.com.br");
  expect(container.textContent).toContain("Respondemos em até 2 dias úteis");
  expect(container.querySelector("form")).toBeNull();
});
