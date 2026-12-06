import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/app/mais" }));

import { CardEspaco } from "./CardEspaco";
import { LinkAgenda } from "./LinkAgenda";
import { TestesDosAparelhos } from "./TestesDosAparelhos";
import { VoltarParaMais } from "./VoltarParaMais";

const GB = 1024 ** 3;

describe("Mais (17)", () => {
  it("um card só para os testes do aparelho", () => {
    const { container } = render(<TestesDosAparelhos testes={[]} />);
    expect(container.querySelectorAll(".cs-card")).toHaveLength(1);
    const card = container.querySelector(".cs-card") as HTMLElement;
    expect(within(card).getByRole("link", { name: "Testar meu aparelho" })).toHaveAttribute("href", "/app/mais/aparelho");
    expect(within(card).getByText("Ninguém testou o aparelho ainda.")).toBeInTheDocument();
  });
  it("sem a lista (quem não é operador), só o botão", () => {
    render(<TestesDosAparelhos testes={null} />);
    expect(screen.getByRole("link", { name: "Testar meu aparelho" })).toBeInTheDocument();
    expect(screen.queryByText(/Ninguém testou/)).not.toBeInTheDocument();
  });
  it("passos da agenda numerados", () => {
    render(<LinkAgenda tokenInicial={null} />);
    const listas = screen.getAllByRole("list");
    expect(listas.every((l) => l.tagName === "OL")).toBe(true);
    expect(within(listas[0]).getAllByRole("listitem").length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText(/→/)).not.toBeInTheDocument();
  });
  it("voltar para Mais com 44 px", () => {
    render(<VoltarParaMais />);
    expect(screen.getByRole("link", { name: "Voltar para Mais" })).toHaveClass("cs-btn", "cs-btn-secondary");
  });
  it("card Espaço no Mais com o uso", () => {
    render(<CardEspaco usadoBytes={2.5 * GB} limiteBytes={10 * GB} />);
    expect(screen.getByRole("heading", { name: "Espaço" })).toBeInTheDocument();
    expect(screen.getByText("2,5 GB de 10,0 GB")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Liberar espaço" })).toHaveAttribute("href", "/app/espaco");
  });
});

describe("Mais (17) — textos", () => {
  it("Google Agenda no computador: clique no +", () => {
    render(<LinkAgenda tokenInicial={null} />);
    expect(screen.getByText("Em Outras agendas, clique no +.")).toBeInTheDocument();
  });
});
