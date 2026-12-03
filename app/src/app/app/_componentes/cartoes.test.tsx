import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/app" }));
import { HojeCliente } from "./HojeCliente";

const base = { hoje: "2026-12-03", agoraIso: "2026-12-03T15:00:00Z", itensHoje: [], semana: [], produtos: [], capasPorProduto: {}, podeEditar: true };

describe("cartões do Estúdio (07d)", () => {
  it("Para revisar leva à sessão; Falta postar leva à aba Vídeos; aviso de espaço abre Liberar espaço", () => {
    render(<HojeCliente {...base} revisar={3} revisarSessao="s1" faltaPostar={5} espacoCheio />);
    expect(screen.getByRole("link", { name: /Para revisar/ })).toHaveAttribute("href", "/app/sessao/s1");
    expect(screen.getByRole("link", { name: /Falta postar/ })).toHaveAttribute("href", "/app/acervo?parte=editados&filtro=nao_postados");
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText(/Seu espaço está quase cheio/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Liberar espaço" })).toHaveAttribute("href", "/app/espaco");
  });

  it("sem nada a revisar nem a postar, os cartões não levam a lugar nenhum e o aviso some", () => {
    render(<HojeCliente {...base} revisar={0} revisarSessao={null} faltaPostar={0} espacoCheio={false} />);
    expect(screen.queryByRole("link", { name: /Para revisar/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Falta postar/ })).toBeNull();
    expect(screen.queryByText(/Seu espaço está quase cheio/)).toBeNull();
  });
});

describe("Em edição", () => {
  it("leva à sessão para ver o andamento", () => {
    render(<HojeCliente {...base} revisar={0} editando={[{ id: "s9", titulo: "Kit Clea" }]} />);
    expect(screen.getByRole("link", { name: "Ver o andamento de Kit Clea" })).toHaveAttribute("href", "/app/sessao/s9");
  });
});
