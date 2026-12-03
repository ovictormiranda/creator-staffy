import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Medir } from "./TesteAparelho";
import { TesteAparelho } from "./TesteAparelho";

const stream = { getTracks: () => [] } as unknown as MediaStream;
const AMBIENTE = { ua: "ua", standalone: false, telaL: 390, telaA: 844, livreMB: 1000, wakeLock: true };

function medirFalso(o: { camera?: "ok" | "negado"; janela?: boolean; aberta?: boolean } = {}) {
  const janela = { fechar: vi.fn(), aberta: vi.fn(() => o.aberta ?? true), botoes: vi.fn(() => ["seekforward"]) };
  const m = {
    abrirCamera: vi.fn(async () =>
      o.camera === "negado"
        ? { camera: { estado: "negado" as const }, stream: null }
        : { camera: { estado: "ok" as const, largura: 1920, altura: 1080, qps: 60 }, stream },
    ),
    gravarAmostra: vi.fn(async () => ({
      gravacao: { estado: "ok" as const, formato: "video/mp4", largura: 1080, altura: 1920, duracaoS: 10, bytes: 15_000_000, mbps: 12 },
      blob: new Blob(["x"]),
    })),
    pararTudo: vi.fn(),
    suportaJanela: vi.fn(() => o.janela ?? true),
    abrirJanela: vi.fn(async () => janela),
    lerAmbiente: vi.fn(async () => AMBIENTE),
  };
  return { m: m as unknown as Medir, janela, cru: m };
}

function visibilidade(estado: "hidden" | "visible") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => estado });
  document.dispatchEvent(new Event("visibilitychange"));
}

URL.createObjectURL = vi.fn(() => "blob:amostra");
URL.revokeObjectURL = vi.fn();

describe("TesteAparelho", () => {
  it("fluxo completo: câmera, amostra, janelinha e envio", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ id: "t1" }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    const { m, janela } = medirFalso();
    render(<TesteAparelho medir={m} />);
    await userEvent.click(screen.getByRole("button", { name: "Testar a câmera" }));
    expect(await screen.findByText(/1920×1080 a 60 qps/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Gravar 10 s" }));
    expect(await screen.findByText(/MP4/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Abrir a janelinha" }));
    expect(await screen.findByText(/abra o app Câmera/)).toBeInTheDocument();
    act(() => visibilidade("hidden"));
    act(() => visibilidade("visible"));
    await userEvent.click(screen.getByRole("button", { name: "Ficou" }));
    await userEvent.click(screen.getByRole("button", { name: "Sim" }));
    await userEvent.click(screen.getByRole("button", { name: "Enviar resultado" }));
    expect(await screen.findByText("Resultado enviado")).toBeInTheDocument();
    const corpo = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe("/api/aparelho/salvar");
    expect(corpo.aparelhoId).toEqual(expect.any(String));
    expect(corpo.resultado.janela).toMatchObject({ estado: "ok", abriu: true, abertaAoVoltar: true, botoes: ["seekforward"], resposta: "ficou", numero: "sim" });
    expect(corpo.resultado.ambiente).toEqual(AMBIENTE);
    expect(janela.fechar).toHaveBeenCalled();
    expect(screen.getByText("janela ficou")).toBeInTheDocument();
  });

  it("câmera negada: explica, pula a gravação e ainda deixa testar a janelinha e enviar", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ id: "t1" }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    const { m } = medirFalso({ camera: "negado" });
    render(<TesteAparelho medir={m} />);
    await userEvent.click(screen.getByRole("button", { name: "Testar a câmera" }));
    expect(await screen.findByText(/Você não liberou a câmera/)).toBeInTheDocument();
    expect(screen.getByText(/Não deu para testar sem a câmera/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Gravar 10 s" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Abrir a janelinha" }));
    await userEvent.click(await screen.findByRole("button", { name: "Sumiu ao gravar" }));
    await userEvent.click(screen.getByRole("button", { name: "Enviar resultado" }));
    expect(await screen.findByText("Resultado enviado")).toBeInTheDocument();
    const corpo = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(corpo.resultado.camera).toEqual({ estado: "negado" });
    expect(corpo.resultado.gravacao).toEqual({ estado: "nao_suportado" });
  });

  it("sem janelinha no aparelho: avisa e marca que nem apareceu", async () => {
    const { m } = medirFalso({ janela: false });
    render(<TesteAparelho medir={m} />);
    expect(screen.getByText(/Este aparelho não abre a janelinha/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Abrir a janelinha" })).toBeNull();
  });

  it("sair da tela desliga a câmera e fecha a janelinha", async () => {
    const { m, janela, cru } = medirFalso();
    const { unmount } = render(<TesteAparelho medir={m} />);
    await userEvent.click(screen.getByRole("button", { name: "Testar a câmera" }));
    await screen.findByText(/1920×1080/);
    await userEvent.click(screen.getByRole("button", { name: "Abrir a janelinha" }));
    await screen.findByText(/abra o app Câmera/);
    unmount();
    expect(cru.pararTudo).toHaveBeenCalledWith(stream);
    expect(janela.fechar).toHaveBeenCalled();
  });

  it("envio que falha deixa tentar de novo", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    const { m } = medirFalso({ camera: "negado", janela: false });
    render(<TesteAparelho medir={m} />);
    await userEvent.click(screen.getByRole("button", { name: "Testar a câmera" }));
    await screen.findByText(/Você não liberou a câmera/);
    await userEvent.click(screen.getByRole("button", { name: "Enviar resultado" }));
    expect(await screen.findByText(/Não consegui enviar/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar resultado" })).toBeEnabled();
  });
});
