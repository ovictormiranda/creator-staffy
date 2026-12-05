import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Passo } from "@/lib/gravacao/navegacao";
import { BlocoRoteiro } from "./BlocoRoteiro";
import { Teleprompter } from "./Teleprompter";

const PASSO: Passo = {
  cenario: 1, parte: "gancho", i: 2, total: 15,
  take: { k: "g3", n: "G3", it: { texto: "Gente, olha o balanço dessa saia", headline: "Olha o balanço", acao: "anda em direção à câmera" } },
};
const base = { passo: PASSO, modo: "parado" as const, gravando: false, aoModo: vi.fn(), aoIr: vi.fn() };

describe("BlocoRoteiro", () => {
  beforeEach(() => localStorage.clear());

  it("mostra onde ela está, a fala e a ação, sem a headline", () => {
    render(<BlocoRoteiro {...base} />);
    expect(screen.getByText("Cenário 1 · Gancho · G3 de 15")).toBeInTheDocument();
    expect(screen.getByText("Gente, olha o balanço dessa saia")).toBeInTheDocument();
    expect(screen.getByText("anda em direção à câmera")).toBeInTheDocument();
    expect(screen.queryByText(/Olha o balanço$/)).toBeNull();
  });

  it("controles avisam para onde ir e trocam o modo", async () => {
    const aoIr = vi.fn();
    const aoModo = vi.fn();
    render(<BlocoRoteiro {...base} aoIr={aoIr} aoModo={aoModo} />);
    for (const [nome, v] of [["Cenário anterior", "cenario-"], ["Próximo cenário", "cenario+"], ["Parte anterior", "parte-"], ["Próxima parte", "parte+"], ["Take anterior", "anterior"], ["Próximo take", "proximo"]] as const) {
      await userEvent.click(screen.getByRole("button", { name: nome }));
      expect(aoIr).toHaveBeenLastCalledWith(v);
    }
    await userEvent.click(screen.getByRole("button", { name: "Teleprompter" }));
    expect(aoModo).toHaveBeenCalledWith("tele");
  });

  it("segurar 300 ms e arrastar muda e guarda a posição; toque curto não arrasta", () => {
    vi.useFakeTimers();
    render(<BlocoRoteiro {...base} />);
    const bloco = screen.getByRole("region", { name: "Roteiro" });
    const alca = screen.getByLabelText("Segure para mover");
    fireEvent.pointerDown(alca, { clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerUp(alca, { pointerId: 1 });
    expect(localStorage.getItem("cs-bloco-pos")).toBeNull();
    fireEvent.pointerDown(alca, { clientX: 100, clientY: 100, pointerId: 1 });
    act(() => vi.advanceTimersByTime(300));
    fireEvent.pointerMove(alca, { clientX: 100, clientY: 100 + window.innerHeight * 0.4, pointerId: 1 });
    fireEvent.pointerUp(alca, { pointerId: 1 });
    const pos = JSON.parse(localStorage.getItem("cs-bloco-pos")!);
    expect(pos.y).toBeGreaterThan(30);
    expect(bloco.style.top).toBe(`${pos.y}%`);
    vi.useRealTimers();
  });

  it("lupas mudam o tamanho do texto e guardam; nos extremos desligam (10)", async () => {
    render(<BlocoRoteiro {...base} />);
    const bloco = screen.getByRole("region", { name: "Roteiro" });
    expect(bloco.style.getPropertyValue("--bloco-escala")).toBe("1");
    await userEvent.click(screen.getByRole("button", { name: "Aumentar texto" }));
    expect(bloco.style.getPropertyValue("--bloco-escala")).toBe("1.15");
    expect(localStorage.getItem("cs-bloco-tam")).toBe("2");
    for (let i = 0; i < 5; i++) await userEvent.click(screen.getByRole("button", { name: "Aumentar texto" }));
    expect(screen.getByRole("button", { name: "Aumentar texto" })).toBeDisabled();
    expect(bloco.style.getPropertyValue("--bloco-escala")).toBe("1.75");
    for (let i = 0; i < 6; i++) await userEvent.click(screen.getByRole("button", { name: "Diminuir texto" }));
    expect(screen.getByRole("button", { name: "Diminuir texto" })).toBeDisabled();
    expect(bloco.style.getPropertyValue("--bloco-escala")).toBe("0.9");
  });

  it("posição guardada estragada cai no padrão", () => {
    localStorage.setItem("cs-bloco-pos", "{\"x\":\"a\",\"y\":900}");
    render(<BlocoRoteiro {...base} />);
    expect(screen.getByRole("region", { name: "Roteiro" }).style.top).toBe("9%");
  });
});

describe("Teleprompter", () => {
  let quadros: FrameRequestCallback[] = [];
  beforeEach(() => {
    localStorage.clear();
    quadros = [];
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => (quadros.push(f), quadros.length));
    vi.stubGlobal("cancelAnimationFrame", () => {});
  });
  const rodarQuadros = (ts: number[]) => ts.forEach((t) => act(() => { const q = quadros; quadros = []; q.forEach((f) => f(t)); }));

  it("parado não rola; gravando rola na velocidade escolhida", () => {
    const { rerender } = render(<Teleprompter texto="fala longa" rodando={false} />);
    rodarQuadros([0, 1000]);
    const rolo = screen.getByTestId("tele-rolo");
    expect(rolo.style.transform).toBe("translateY(0px)");
    rerender(<Teleprompter texto="fala longa" rodando />);
    rodarQuadros([0, 1000]);
    expect(rolo.style.transform).toBe("translateY(-40px)");
  });

  it("a linha de velocidade diz Velocidade (10)", () => {
    render(<Teleprompter texto="x" rodando={false} />);
    expect(screen.getByText("Velocidade")).toBeInTheDocument();
  });

  it("velocidade + guarda 50", async () => {
    render(<Teleprompter texto="x" rodando={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Mais rápido" }));
    expect(localStorage.getItem("cs-tele-vel")).toBe("50");
  });
});
