import { act, render, screen, waitFor, within } from "@testing-library/react";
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
    expect(await screen.findByText("Gancho · G1 de 2")).toBeInTheDocument();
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

  it("essa é a boa: fecha a folha e já vai para o próximo take", async () => {
    montar();
    await screen.findByText(/G1 de 2/);
    await gravar();
    await parar();
    await userEvent.click(await screen.findByRole("button", { name: "Essa é a boa ✓" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Gancho · G2 de 2")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("G1 marcado como a boa");
  });

  it("guardar e gravar de novo: fecha a folha e fica no mesmo take", async () => {
    montar();
    await screen.findByText(/G1 de 2/);
    await gravar();
    await parar();
    await userEvent.click(await screen.findByRole("button", { name: "Guardar e gravar de novo" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Gancho · G1 de 2")).toBeInTheDocument();
  });

  it("a folha mostra a prévia do take para assistir", async () => {
    URL.createObjectURL = vi.fn(() => "blob:previa");
    URL.revokeObjectURL = vi.fn();
    montar();
    await screen.findByText(/G1 de 2/);
    await gravar();
    await parar();
    const v = await screen.findByLabelText("Prévia do take");
    expect(v).toHaveAttribute("src", "blob:previa");
  });

  it("se não der para marcar a boa no aparelho, avisa em vez de ficar parado", async () => {
    const { guarda } = montar();
    await screen.findByText(/G1 de 2/);
    await gravar();
    await parar();
    vi.spyOn(guarda, "marcar").mockRejectedValueOnce(new Error("opfs"));
    await userEvent.click(await screen.findByRole("button", { name: "Essa é a boa ✓" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não consegui marcar este take");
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
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Gancho · G1 de 2")).toBeInTheDocument();
  });

  it("10: cenário no topo, fora do bloco; navegação numa barra própria, desligada enquanto grava", async () => {
    montar();
    const roteiro = await screen.findByRole("region", { name: "Roteiro" });
    expect(within(roteiro).getByText("Gancho · G1 de 2")).toBeInTheDocument();
    expect(within(roteiro).queryByText(/Cenário/)).toBeNull();
    const topo = screen.getByRole("group", { name: "Cenário" });
    expect(within(topo).getByText("Cenário 1")).toBeInTheDocument();
    const barra = screen.getByRole("navigation", { name: "Takes" });
    for (const n of ["Take anterior", "Parte anterior", "Próxima parte", "Próximo take"]) expect(within(barra).getByRole("button", { name: n })).toBeEnabled();
    await gravar();
    for (const n of ["Cenário anterior", "Próximo cenário", "Take anterior", "Parte anterior", "Próxima parte", "Próximo take"]) expect(screen.getByRole("button", { name: n })).toBeDisabled();
    await parar();
  });

  it("próximo take muda o bloco", async () => {
    montar();
    await screen.findByText(/G1 de 2/);
    await userEvent.click(screen.getByRole("button", { name: "Próximo take" }));
    expect(screen.getByText("Gancho · G2 de 2")).toBeInTheDocument();
  });

  it("câmera negada: explica, diz como liberar e segue com o roteiro em outra tela", async () => {
    const { aoJeitoDeSempre } = montar({ camera: "negado" });
    expect(await screen.findByText("Ah, não conseguimos acessar a sua câmera! Então, vamos seguir com o roteiro em outra tela.")).toBeInTheDocument();
    expect(screen.getByText(/Ajustes → Apps → Safari → Câmera/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Seguir com o roteiro em outra tela" }));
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

  it("enquanto o take anterior ainda está sendo guardado, gravar e Terminei esperam; depois vem a tentativa 2", async () => {
    const { deps } = montar();
    let solta: (v: "ok") => void = () => {};
    (deps.registrarTake as ReturnType<typeof vi.fn>).mockImplementationOnce(() => new Promise((r) => (solta = r)));
    await screen.findByText(/G1 de 2/);
    await gravar();
    await userEvent.click(screen.getByRole("button", { name: "Parar" }));
    expect(screen.getByRole("button", { name: "Gravar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Terminei" })).toBeDisabled();
    await act(async () => solta("ok"));
    await screen.findByRole("heading", { name: "Gancho G1 · tentativa 1" });
    await gravar();
    await parar();
    expect(await screen.findByRole("heading", { name: "Gancho G1 · tentativa 2" })).toBeInTheDocument();
    expect((await deps.guarda.listar("s1")).length).toBe(2);
  });

  it("dois toques rápidos em gravar abrem um gravador só", async () => {
    const { deps } = montar();
    const abrir = deps.guarda.abrir;
    deps.guarda.abrir = vi.fn(async (...a: Parameters<typeof abrir>) => {
      await new Promise((r) => setTimeout(r, 20));
      return abrir(...a);
    });
    await screen.findByText(/G1 de 2/);
    const b = screen.getByRole("button", { name: "Gravar" });
    await userEvent.click(b);
    await userEvent.click(b);
    await waitFor(() => expect(deps.gravarTake).toHaveBeenCalledTimes(1));
    expect(deps.guarda.abrir).toHaveBeenCalledTimes(1);
  });

  it("erro ao começar a gravar avisa, solta a fila e libera o botão", async () => {
    const { deps } = montar();
    deps.guarda.abrir = vi.fn(async () => { throw new Error("cheio"); });
    await screen.findByText(/G1 de 2/);
    await gravar();
    expect(await screen.findByText(/Não consegui gravar/)).toBeInTheDocument();
    expect(deps.envios.retomar).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Gravar" })).toBeEnabled();
  });

  it("pede de novo a tela acesa quando ela volta para o app", async () => {
    const { deps } = montar();
    await screen.findByText(/G1 de 2/);
    const antes = (deps.travarTela as ReturnType<typeof vi.fn>).mock.calls.length;
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    await waitFor(() => expect((deps.travarTela as ReturnType<typeof vi.fn>).mock.calls.length).toBe(antes + 1));
  });
});

