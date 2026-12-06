import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
let rota = "/app";
vi.mock("next/navigation", () => ({ usePathname: () => rota, useRouter: () => ({ push }) }));

import { Casca, secaoAtiva } from "./Casca";

describe("Casca", () => {
  beforeEach(() => push.mockReset());
  it("secaoAtiva pela rota", () => {
    expect(secaoAtiva("/app")).toBe("estudio");
    expect(secaoAtiva("/app/agenda")).toBe("agenda");
    expect(secaoAtiva("/app/agenda/semana")).toBe("agenda");
    expect(secaoAtiva("/app/videos")).toBe("videos");
    expect(secaoAtiva("/app/acervo")).toBe("videos");
    expect(secaoAtiva("/app/mais")).toBe("mais");
    expect(secaoAtiva("/app/produtos")).toBe("produtos");
    expect(secaoAtiva("/app/produtos/abc")).toBe("produtos");
  });
  it("aba Mais ativa em /app/espaco", () => {
    expect(secaoAtiva("/app/espaco")).toBe("mais");
  });
  it("marca a aba ativa e navega ao tocar", async () => {
    rota = "/app/agenda";
    render(<Casca>conteúdo</Casca>);
    const abas = screen.getAllByRole("button", { name: /Agenda/ });
    expect(abas.some((b) => b.getAttribute("aria-current") === "page")).toBe(true);
    await userEvent.click(screen.getAllByRole("button", { name: /Mais/ })[0]);
    expect(push).toHaveBeenCalledWith("/app/mais");
    expect(screen.getByText("conteúdo")).toBeInTheDocument();
  });
  it("barra com Estúdio, Produtos, Agenda, Acervo e Mais; Produtos leva a /app/produtos", async () => {
    rota = "/app";
    render(<Casca>x</Casca>);
    const nomes = screen.getAllByRole("button").map((b) => b.textContent?.trim()).filter(Boolean);
    expect(nomes.slice(0, 5)).toEqual(["Estúdio", "Produtos", "Agenda", "Acervo", "Mais"]);
    await userEvent.click(screen.getAllByRole("button", { name: /Produtos/ })[0]);
    expect(push).toHaveBeenCalledWith("/app/produtos");
  });
});
