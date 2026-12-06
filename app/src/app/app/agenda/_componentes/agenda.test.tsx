import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => "/app/agenda" }));

import { AgendaVista, type Visao } from "./AgendaVista";

const celular = (sim: boolean) =>
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: sim, media: q, addEventListener: () => {}, removeEventListener: () => {} }));
const abrir = (visao: Visao, visaoNoEndereco: boolean) =>
  render(
    <AgendaVista
      visao={visao}
      visaoNoEndereco={visaoNoEndereco}
      dia="2026-12-03"
      inicio="2026-11-30"
      fim="2026-12-06"
      anterior="2026-11-23"
      proximo="2026-12-07"
      hoje="2026-12-03"
      agoraIso="2026-12-03T15:00:00Z"
      itens={[]}
      produtos={[]}
      podeEditar
    />,
  );

beforeEach(() => vi.clearAllMocks());

describe("AgendaVista (17)", () => {
  it("agenda: celular sem visão no endereço abre no Dia; com ?visao=semana fica na Semana", () => {
    celular(true);
    const { unmount } = abrir("semana", false);
    expect(nav.replace).toHaveBeenCalledWith("/app/agenda?visao=dia&dia=2026-12-03");
    unmount();
    nav.replace.mockClear();
    abrir("semana", true);
    expect(nav.replace).not.toHaveBeenCalled();
  });
  it("no computador fica na Semana", () => {
    celular(false);
    abrir("semana", false);
    expect(nav.replace).not.toHaveBeenCalled();
  });
  it("legenda junta riscado", () => {
    celular(false);
    const { container } = abrir("semana", true);
    const legenda = container.querySelector(".ag-legenda")!;
    expect(legenda.querySelector("s")?.textContent).toBe("adiado ou cancelado");
    expect(screen.queryByText(/riscado:/)).not.toBeInTheDocument();
  });
});
