import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { opfsFalso } from "@/lib/gravacao/__teste__/opfsFalso";
import { criarGuarda } from "@/lib/gravacao/guarda";
import type { Sessao } from "@/lib/preparacao/tipos";
import { GravarPeloApp, type DepsGravar } from "./GravarPeloApp";

vi.mock("@/lib/preparacao/regras", async (orig) => {
  const real = await orig<typeof import("@/lib/preparacao/regras")>();
  const t = (k: string) => ({ k, n: k.toUpperCase(), it: { texto: `fala ${k}`, acao: `ação ${k}` } });
  return { ...real, plano: () => [{ nome: "1", g: [t("g1"), t("g2")], m: [t("m1")], c: [], u: [] }] };
});

const SESSAO = { id: "s1", tipo: "normal", status: "gravando", feitos: {} } as unknown as Sessao;
const stream = { getTracks: () => [] } as unknown as MediaStream;

function montar(o: { camera?: "ok" | "negado"; livreMB?: number; standalone?: boolean } = {}) {
  const parado = { duracaoS: 4, bytes: 2_000_000 };
  const take = { parar: vi.fn(async () => parado), cancelar: vi.fn(async () => {}) };
  const guarda = criarGuarda(opfsFalso().raiz);
  const deps: DepsGravar = {
    abrirCamera: vi.fn(async () =>
      o.camera === "negado" ? { camera: { estado: "negado" as const }, stream: null } : { camera: { estado: "ok" as const, largura: 2160, altura: 3840, qps: 30 }, stream },
    ),
    pararTudo: vi.fn(),
    lerAmbiente: vi.fn(async () => ({ ua: "", standalone: o.standalone ?? true, telaL: 1, telaA: 1, livreMB: o.livreMB ?? 40000, wakeLock: true })),
    formato: () => "video/mp4",
    gravarTake: vi.fn((_s, escritor) => {
      void escritor.escrever(new Blob(["x"]));
      return take;
    }),
    guarda,
    registrarTake: vi.fn(async () => "ok" as const),
    filaDosTakes: vi.fn(async () => {}),
    descartar: vi.fn(async () => {}),
    envios: { pausar: vi.fn(), retomar: vi.fn(), lista: () => [], assinar: () => () => {} },
    marcarBoaNoServidor: vi.fn(async () => {}),
    listarBrutos: vi.fn(async () => []),
    travarTela: vi.fn(async () => ({ release: vi.fn(async () => {}) })),
  };
  const despachar = vi.fn(() => undefined);
  const aoJeitoDeSempre = vi.fn();
  const r = render(<GravarPeloApp sessao={SESSAO} podeEditar despachar={despachar} aoJeitoDeSempre={aoJeitoDeSempre} deps={deps} />);
  return { deps, take, despachar, aoJeitoDeSempre, guarda, ...r };
}

const gravar = () => userEvent.click(screen.getByRole("button", { name: "Gravar" }));
const parar = () => userEvent.click(screen.getByRole("button", { name: "Parar" }));

describe("GravarPeloApp", () => {
  beforeEach(() => localStorage.clear());

  it("grava um take: pausa a fila, para, guarda, registra, retoma e abre a folha", async () => {
    const { deps } = montar();
    expect(await screen.findByText("Cenário 1 · Gancho · G1 de 2")).toBeInTheDocument();
    await gravar();
    expect(deps.envios.pausar).toHaveBeenCalled();
    await parar();
    expect(await screen.findByRole("heading", { name: "Gancho G1 · tentativa 1" })).toBeInTheDocument();
    expect(deps.registrarTake).toHaveBeenCalled();
    expect(deps.envios.retomar).toHaveBeenCalled();
    expect(deps.filaDosTakes).toHaveBeenCalledWith("s1");
    const [g] = await deps.guarda.listar("s1");
    expect(g.marca).toMatchObject({ k: "g1", tentativa: 1, duracaoS: 4, largura: 2160, altura: 3840 });
  });

  it("essa é a boa: marca feito no roteiro e no servidor", async () => {
    const { deps, despachar } = montar();
    await screen.findByText(/G1 de 2/);
    await gravar();
    // depois de parar, o servidor já tem o take registrado
    (deps.listarBrutos as ReturnType<typeof vi.fn>).mockResolvedValue([{ id: "b1", nome: "c1-gancho-G1-t1.mp4", tamanho: 1, status: "enviando", ordem: 1, take: { jeito: 1, cenario: 1, parte: "gancho", k: "g1", n: "G1", tentativa: 1, boa: false } }]);
    await parar();
    await userEvent.click(await screen.findByRole("button", { name: "Essa é a boa ✓" }));
    expect(despachar).toHaveBeenCalledWith({ t: "feito", k: "g1", v: true });
    await waitFor(() => expect(deps.marcarBoaNoServidor).toHaveBeenCalledWith("b1", true));
    const [g] = await deps.guarda.listar("s1");
    expect(g.marca.boa).toBe(true);
  });

  it("gravar de novo com a folha aberta guarda e começa a tentativa 2", async () => {
    montar();
    await screen.findByText(/G1 de 2/);
    await gravar();
    await parar();
    await screen.findByRole("heading", { name: "Gancho G1 · tentativa 1" });
    await gravar();
    await parar();
    expect(await screen.findByRole("heading", { name: "Gancho G1 · tentativa 2" })).toBeInTheDocument();
  });

  it("descartar chama o descarte", async () => {
    const { deps } = montar();
    await screen.findByText(/G1 de 2/);
    await gravar();
    await parar();
    await userEvent.click(await screen.findByRole("button", { name: "Descartar" }));
    expect(deps.descartar).toHaveBeenCalled();
  });

  it("próximo take muda o bloco", async () => {
    montar();
    await screen.findByText(/G1 de 2/);
    await userEvent.click(screen.getByRole("button", { name: "Próximo take" }));
    expect(screen.getByText("Cenário 1 · Gancho · G2 de 2")).toBeInTheDocument();
  });

  it("câmera negada: explica e oferece o jeito de sempre", async () => {
    const { aoJeitoDeSempre } = montar({ camera: "negado" });
    expect(await screen.findByText(/não liberou a câmera/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Usar o jeito de sempre" }));
    expect(aoJeitoDeSempre).toHaveBeenCalled();
  });

  it("avisa pouco espaço e Safari não instalado", async () => {
    montar({ livreMB: 900, standalone: false });
    expect(await screen.findByText(/pouco espaço/i)).toBeInTheDocument();
    expect(screen.getByText(/Tela de Início/)).toBeInTheDocument();
  });

  it("sair no meio da gravação para o gravador (fica incompleta) e desliga a câmera", async () => {
    const { deps, take, unmount } = montar();
    await screen.findByText(/G1 de 2/);
    await gravar();
    act(() => unmount());
    await waitFor(() => expect(take.parar).toHaveBeenCalled());
    expect(deps.pararTudo).toHaveBeenCalledWith(stream);
    expect(deps.envios.retomar).toHaveBeenCalled();
  });

  it("terminei avança a etapa", async () => {
    const { despachar } = montar();
    await screen.findByText(/G1 de 2/);
    await userEvent.click(screen.getByRole("button", { name: "Terminei" }));
    expect(despachar).toHaveBeenCalledWith(expect.objectContaining({ t: "terminei" }));
  });
});
