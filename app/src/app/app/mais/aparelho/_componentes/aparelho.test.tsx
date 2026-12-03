import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Medir } from "./TesteAparelho";
import { TesteAparelho } from "./TesteAparelho";

const stream = { getTracks: () => [] } as unknown as MediaStream;
const AMBIENTE = { ua: "ua", standalone: false, telaL: 390, telaA: 844, livreMB: 1000, wakeLock: true };

function medirFalso(o: { camera?: "ok" | "negado"; janela?: boolean; aberta?: boolean } = {}) {
  const janela = {
    fechar: vi.fn(),
    aberta: vi.fn(() => o.aberta ?? true),
    botoes: vi.fn(() => ["seekforward"]),
    video: document.createElement("video"),
    entrar: vi.fn(async () => {}),
  };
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
    prepararJanela: vi.fn(async () => janela),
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
    await userEvent.click(await screen.findByRole("button", { name: "Abrir a janelinha" }));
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
    await userEvent.click(await screen.findByRole("button", { name: "Abrir a janelinha" }));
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
    await userEvent.click(await screen.findByRole("button", { name: "Abrir a janelinha" }));
    await screen.findByText(/abra o app Câmera/);
    unmount();
    expect(cru.pararTudo).toHaveBeenCalledWith(stream);
    expect(janela.fechar).toHaveBeenCalled();
  });

  it("sair com a permissão da câmera ainda aberta desliga a câmera que chegar depois", async () => {
    const { m, cru } = medirFalso({ janela: false });
    let liberar: (v: unknown) => void = () => {};
    cru.abrirCamera.mockImplementationOnce(() => new Promise((ok) => { liberar = ok; }) as never);
    const { unmount } = render(<TesteAparelho medir={m} />);
    await userEvent.click(screen.getByRole("button", { name: "Testar a câmera" }));
    unmount();
    await act(async () => liberar({ camera: { estado: "ok", largura: 1, altura: 1, qps: 1 }, stream }));
    expect(cru.pararTudo).toHaveBeenLastCalledWith(stream);
  });

  it("janelinha que não abre deixa tentar de novo e não conta como 'nem apareceu'", async () => {
    const { m, janela } = medirFalso();
    janela.entrar.mockRejectedValueOnce(new Error("sem gesto"));
    render(<TesteAparelho medir={m} />);
    await userEvent.click(await screen.findByRole("button", { name: "Abrir a janelinha" }));
    expect(await screen.findByText(/A janelinha não abriu/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText(/abra o app Câmera/)).toBeInTheDocument();
  });

  it("falha ao ler o aparelho não trava o envio", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ id: "t" }), { status: 200 })));
    const { m, cru } = medirFalso({ camera: "negado", janela: false });
    cru.lerAmbiente.mockRejectedValueOnce(new Error("x"));
    render(<TesteAparelho medir={m} />);
    await userEvent.click(screen.getByRole("button", { name: "Testar a câmera" }));
    await screen.findByText(/Você não liberou a câmera/);
    await userEvent.click(screen.getByRole("button", { name: "Enviar resultado" }));
    expect(await screen.findByText(/Não consegui enviar/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar resultado" })).toBeEnabled();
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
