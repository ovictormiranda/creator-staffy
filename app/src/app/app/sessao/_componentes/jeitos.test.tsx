import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { curadoriaExemplo, roteiroExemplo } from "@/lib/preparacao/__dourado__/fixtures";
import { novaSessao } from "@/lib/preparacao/sessao";
import type { Sessao } from "@/lib/preparacao/tipos";
import { Preparacao } from "./Preparacao";

const fila = vi.fn(async () => {});
vi.mock("@/lib/gravacao/registro", () => ({ filaDosTakes: (...a: unknown[]) => fila(...(a as [])), registrarTake: vi.fn(), descartar: vi.fn() }));
const disponiveis = vi.fn(() => [{ jeito: 1 }, { jeito: 3 }]);
vi.mock("@/lib/gravacao/jeito", async (orig) => ({ ...(await orig<typeof import("@/lib/gravacao/jeito")>()), jeitosDisponiveis: () => disponiveis() }));
vi.mock("./gravar/GravarPeloApp", () => ({
  GravarPeloApp: ({ aoJeitoDeSempre }: { aoJeitoDeSempre(): void }) => (
    <div>
      câmera do app
      <button type="button" onClick={aoJeitoDeSempre}>
        Seguir com o roteiro em outra tela
      </button>
    </div>
  ),
}));

const S = "44444444-4444-4444-8444-444444444444";
const ctx = { roteiro: roteiroExemplo(), curadoria: curadoriaExemplo() };
const agora = Date.now();
const sessao = (extra: Partial<Sessao> = {}): Sessao =>
  ({ ...novaSessao(roteiroExemplo(), agora - 600_000), id: S, tipo: "normal", produto_id: "p", cen: 2, modo: "mesmo", status: "pronto", prep_fim: agora - 300_000, ...extra }) as Sessao;
const montar = (s: Sessao) => render(<Preparacao inicial={{ sessao: s, updatedAt: "v0" }} ctx={ctx} produto={{ nome: "Blusa", fotoUrl: null, curadoria: false }} podeEditar />);

beforeEach(() => {
  sessionStorage.clear();
  fila.mockClear();
  disponiveis.mockImplementation(() => [{ jeito: 1 }, { jeito: 3 }]);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ updated_at: "v1", brutos: [] }), { status: 200 })));
});

describe("escolher o jeito de gravar", () => {
  it("com câmera e armazenamento, oferece os dois; gravar pelo app abre a câmera neste aparelho", async () => {
    montar(sessao());
    expect(screen.getByRole("button", { name: /Vendo o roteiro em outra tela/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Gravar pelo app/ }));
    expect(await screen.findByText("câmera do app")).toBeInTheDocument();
    expect(sessionStorage.getItem(`cs-jeito:${S}`)).toBe("1");
  });

  it("sem câmera no aparelho, só o jeito de sempre", () => {
    disponiveis.mockImplementation(() => [{ jeito: 3 }]);
    montar(sessao());
    expect(screen.queryByRole("button", { name: /Gravar pelo app/ })).toBeNull();
  });

  it("gravando sem jeito escolhido neste aparelho mostra o roteiro, com atalho para a câmera; e recupera takes guardados", async () => {
    montar(sessao({ status: "gravando", rec_ini: agora - 60_000 }));
    expect(screen.getByText("Ao chegar aqui, diga “CENÁRIO 1”.")).toBeInTheDocument();
    expect(fila).toHaveBeenCalledWith(S);
    await userEvent.click(screen.getByRole("button", { name: "Gravar pelo app" }));
    expect(await screen.findByText("câmera do app")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Seguir com o roteiro em outra tela" }));
    expect(screen.getByText("Ao chegar aqui, diga “CENÁRIO 1”.")).toBeInTheDocument();
  });
});
