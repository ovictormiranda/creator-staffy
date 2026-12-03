import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LiberarEspaco } from "./LiberarEspaco";

const cliente = vi.hoisted(() => ({ liberarBrutos: vi.fn(async () => 3 * 1024 ** 3), listarEspaco: vi.fn() }));
vi.mock("@/lib/espaco/cliente", () => cliente);
const salvar = vi.hoisted(() => ({ salvarNoIphone: vi.fn(async () => "baixado") }));
vi.mock("@/lib/revisao/salvar", () => salvar);

const GB = 1024 ** 3;
const inicial = {
  usadoBytes: 8.6 * GB,
  limiteBytes: 10 * GB,
  brutos: [
    { id: "b1", sessaoId: "s1", produto: "Saia midi", nome: "IMG_1.MOV", tamanho: 2 * GB, criadoEm: "2026-11-30T15:00:00Z" },
    { id: "b2", sessaoId: "s2", produto: "Blusa", nome: "IMG_2.MOV", tamanho: 1 * GB, criadoEm: "2026-11-28T15:00:00Z" },
  ],
};

beforeEach(() => vi.clearAllMocks());

describe("LiberarEspaco", () => {
  it("mostra o uso, a lista e o aviso dos 30 dias", () => {
    render(<LiberarEspaco inicial={inicial} podeApagar />);
    expect(screen.getByText("8,6 GB de 10,0 GB usados")).toBeInTheDocument();
    expect(screen.getByText("IMG_1.MOV")).toBeInTheDocument();
    expect(screen.getByText(/Saia midi · 30\/11 · 2,0 GB/)).toBeInTheDocument();
    expect(screen.getByText(/até 30 dias/)).toBeInTheDocument();
  });

  it("Salvar no iPhone baixa o bruto original", async () => {
    const u = userEvent.setup();
    render(<LiberarEspaco inicial={inicial} podeApagar />);
    const item = screen.getByText("IMG_1.MOV").closest("li")!;
    await u.click(within(item).getByRole("button", { name: "Salvar no iPhone" }));
    expect(salvar.salvarNoIphone).toHaveBeenCalledWith({ id: "b1", nome: "IMG_1.MOV" }, "bruto");
  });

  it("apagar pede confirmação com o total e libera só os marcados", async () => {
    const u = userEvent.setup();
    render(<LiberarEspaco inicial={inicial} podeApagar />);
    expect(screen.getByRole("button", { name: /Apagar os marcados/ })).toBeDisabled();
    await u.click(screen.getByRole("checkbox", { name: "Marcar IMG_1.MOV" }));
    await u.click(screen.getByRole("checkbox", { name: "Marcar IMG_2.MOV" }));
    await u.click(screen.getByRole("button", { name: /Apagar os marcados/ }));
    const quadro = await screen.findByRole("dialog", { name: "Apagar 2 brutos?" });
    expect(within(quadro).getByText(/3,0 GB/)).toBeInTheDocument();
    expect(cliente.liberarBrutos).not.toHaveBeenCalled();
    await u.click(within(quadro).getByRole("button", { name: "Apagar" }));
    expect(cliente.liberarBrutos).toHaveBeenCalledWith(["b1", "b2"]);
    expect(screen.queryByText("IMG_1.MOV")).not.toBeInTheDocument();
    expect(await screen.findByText("Nada para liberar agora")).toBeInTheDocument();
  });

  it("se a lista mudou (409), nada sai e a lista é recarregada", async () => {
    const u = userEvent.setup();
    cliente.liberarBrutos.mockRejectedValueOnce(Object.assign(new Error("regra"), { status: 409 }));
    cliente.listarEspaco.mockResolvedValueOnce({ ...inicial, brutos: [inicial.brutos[1]] });
    render(<LiberarEspaco inicial={inicial} podeApagar />);
    await u.click(screen.getByRole("checkbox", { name: "Marcar IMG_1.MOV" }));
    await u.click(screen.getByRole("button", { name: /Apagar os marcados/ }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Apagar" }));
    expect(await screen.findByText(/nada foi apagado/)).toBeInTheDocument();
    expect(screen.queryByText("IMG_1.MOV")).not.toBeInTheDocument();
    expect(screen.getByText("IMG_2.MOV")).toBeInTheDocument();
  });

  it("operador vê a lista sem apagar", () => {
    render(<LiberarEspaco inicial={inicial} podeApagar={false} />);
    expect(screen.getByText("IMG_1.MOV")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Apagar/ })).toBeNull();
  });
});
