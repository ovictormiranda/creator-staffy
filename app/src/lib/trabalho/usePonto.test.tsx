import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EtapaTrabalho } from "./blocos";
import { usePonto } from "./usePonto";

function Teste({ etapa, exigeToque }: { etapa: EtapaTrabalho | null; exigeToque?: boolean }) {
  usePonto("s1", etapa, { exigeToque });
  return null;
}
let fetchMock: ReturnType<typeof vi.fn>;
let visivel = "visible";
beforeEach(() => {
  vi.useFakeTimers();
  fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  visivel = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visivel as DocumentVisibilityState);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const minutos = (n: number) => act(() => void vi.advanceTimersByTime(n * 60_000));

describe("usePonto (23)", () => {
  it("bate ao abrir e a cada minuto enquanto ela mexe", () => {
    render(<Teste etapa="curadoria" />);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)).toEqual({ sessaoId: "s1", etapa: "curadoria" });
    minutos(3);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
  it("parada há mais de 10 min para de bater; voltou a mexer, volta a bater", () => {
    render(<Teste etapa="revisao" />);
    minutos(15);
    const n = fetchMock.mock.calls.length;
    minutos(3);
    expect(fetchMock.mock.calls.length).toBe(n);
    fireEvent.pointerDown(window);
    minutos(1);
    expect(fetchMock.mock.calls.length).toBe(n + 1);
  });
  it("gravação (sem exigir toque) bate mesmo parada; aba escondida não bate", () => {
    render(<Teste etapa="gravacao" exigeToque={false} />);
    minutos(15);
    expect(fetchMock).toHaveBeenCalledTimes(16);
    visivel = "hidden";
    minutos(2);
    expect(fetchMock).toHaveBeenCalledTimes(16);
  });
  it("sem etapa não bate", () => {
    render(<Teste etapa={null} />);
    minutos(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
