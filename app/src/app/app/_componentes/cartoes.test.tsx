import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/app" }));
import { HojeCliente } from "./HojeCliente";

const base = { hoje: "2026-12-03", agoraIso: "2026-12-03T15:00:00Z", itensHoje: [], semana: [], produtos: [], capasPorProduto: {}, podeEditar: true };

const zeros = { faltaEnviar: 0, emEdicao: 0, paraRevisar: 0, faltaPostar: 0 };

describe("contadores do Estúdio (07h)", () => {
  it("os 4 aparecem sempre, com 0, e levam ao Acervo filtrado", () => {
    render(<HojeCliente {...base} contadores={zeros} />);
    expect(screen.getByRole("link", { name: /Falta enviar/ })).toHaveAttribute("href", "/app/acervo?parte=brutos&filtro=enviar");
    expect(screen.getByRole("link", { name: /Em edição/ })).toHaveAttribute("href", "/app/acervo?parte=brutos&filtro=edicao");
    expect(screen.getByRole("link", { name: /Para revisar/ })).toHaveAttribute("href", "/app/acervo?parte=editados&filtro=revisar");
    expect(screen.getByRole("link", { name: /Falta postar/ })).toHaveAttribute("href", "/app/acervo?parte=editados&filtro=nao_postados");
    expect(screen.getAllByText("0")).toHaveLength(4);
  });
  it("mostra os números e o aviso de espaço", () => {
    render(<HojeCliente {...base} contadores={{ faltaEnviar: 1, emEdicao: 2, paraRevisar: 22, faltaPostar: 5 }} espacoCheio />);
    expect(screen.getByText("22")).toBeInTheDocument();
    expect(screen.getByText(/Seu espaço está quase cheio/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Liberar espaço" })).toHaveAttribute("href", "/app/espaco");
  });
});

describe("topo do Estúdio (09)", () => {
  it("Produtos no lugar de Programar, e o + Compromisso continua", () => {
    render(<HojeCliente {...base} contadores={zeros} />);
    expect(screen.getByRole("link", { name: "Produtos" })).toHaveAttribute("href", "/app/produtos");
    expect(screen.getByRole("button", { name: /Compromisso/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Programar/ })).toBeNull();
  });
});
