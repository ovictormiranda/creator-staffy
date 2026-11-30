import { render } from "@testing-library/react";
import Privacidade from "./privacidade/page";
import Termos from "./termos/page";

const SECOES = {
  privacidade: ["Quem somos", "Que dados tratamos", "Para que usamos", "Com quem compartilhamos",
    "Por quanto tempo guardamos", "Como protegemos", "Seus direitos", "Cookies", "Inteligência artificial",
    "Menores de idade", "Mudanças nesta política"],
  termos: ["O serviço", "Sua conta", "Seu conteúdo", "Uso aceitável", "TikTok e TikTok Shop",
    "Inteligência artificial", "Disponibilidade e responsabilidade", "Encerramento e exportação",
    "Mudanças nestes termos", "Lei e foro"],
};

describe.each([
  ["privacidade", Privacidade, "Política de privacidade"],
  ["termos", Termos, "Termos de uso"],
] as const)("%s", (chave, Pagina, titulo) => {
  it("tem título, data de atualização e todas as seções", () => {
    const { getByRole, getAllByRole, getByText } = render(<Pagina />);
    expect(getByRole("heading", { level: 1 }).textContent).toBe(titulo);
    expect(getByText("Atualizado em 30 de novembro de 2026")).toBeTruthy();
    expect(getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(SECOES[chave]);
  });

  it("o sumário tem um link por seção, e cada link encontra a sua seção", () => {
    const { container, getByRole } = render(<Pagina />);
    const links = [...getByRole("navigation", { name: "Sumário" }).querySelectorAll("a")];
    expect(links).toHaveLength(SECOES[chave].length);
    for (const a of links) {
      const id = a.getAttribute("href")!.slice(1);
      expect(container.querySelector(`[id="${id}"]`)?.tagName).toBe("H2");
    }
  });
});

it("a privacidade identifica a controladora e o canal do titular", () => {
  const { container } = render(<Privacidade />);
  expect(container.textContent).toContain("Miranda Labs");
  expect(container.textContent).toContain("60.991.097/0001-73");
  expect(container.textContent).toContain("suporte@creatorstaffy.com.br");
  expect(container.textContent).toContain("art. 18");
});

it("a privacidade lista o Modal, os registros de acesso do Marco Civil e o direito de reclamar à ANPD", () => {
  const { container } = render(<Privacidade />);
  const t = container.textContent!;
  expect(t).toContain("Modal");
  expect(t).toContain("Marco Civil");
  expect(t).toContain("6 meses");
  expect(t).toContain("ANPD");
  expect(t).toContain("90 dias");
});

it("os termos dizem que o serviço é para maiores de 18 anos", () => {
  const { container } = render(<Termos />);
  expect(container.textContent).toContain("maiores de 18 anos");
});

it("os termos também indicam o e-mail de suporte", () => {
  const { container } = render(<Termos />);
  expect(container.textContent).toContain("suporte@creatorstaffy.com.br");
});
