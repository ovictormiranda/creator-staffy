import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { curadoriaExemplo, roteiroExemplo } from "@/lib/preparacao/__dourado__/fixtures";
import { novaSessaoUnica } from "@/lib/preparacao/sessao";
import type { Sessao } from "@/lib/preparacao/tipos";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }), usePathname: () => "/app/avulso" }));

import { FormAvulso } from "./FormAvulso";
import { Preparacao } from "./Preparacao";

const P = "66666666-6666-4666-8666-666666666666";
const fetchMock = vi.fn(async (_u: string, _i?: RequestInit) => new Response(JSON.stringify({ id: "S1", updated_at: "v1" }), { status: 200 }));
beforeEach(() => {
  fetchMock.mockClear();
  push.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

describe("FormAvulso", () => {
  it("avulso sem a opção de curtos", () => {
    render(<FormAvulso produtos={[{ id: P, nome: "Blusa" }]} />);
    expect(screen.queryByText(/curtos/)).not.toBeInTheDocument();
  });
  it("sem produto exige o nome", async () => {
    render(<FormAvulso produtos={[{ id: P, nome: "Blusa" }]} />);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Produto" }), "");
    await userEvent.click(screen.getByRole("button", { name: "Criar e escolher o vídeo" }));
    expect(screen.getByText("Digite o nome do produto.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("cria com os três primeiros marcados e abre a sessão", async () => {
    render(<FormAvulso produtos={[{ id: P, nome: "Blusa" }]} />);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Produto" }), "");
    await userEvent.type(screen.getByLabelText("Nome do produto"), "Biquíni listrado");
    await userEvent.type(screen.getByLabelText(/Observações/), "deixar mais dinâmico");
    await userEvent.click(screen.getByRole("button", { name: "Criar e escolher o vídeo" }));
    const corpo = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/sessao/avulso");
    expect(corpo).toEqual({ nome: "Biquíni listrado", pedido: { o_que: { cortes: true, audio: true, textos: true, curto: false }, obs: "deixar mais dinâmico" } });
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/app/sessao/S1"));
  });
  it("com produto manda o id do produto", async () => {
    render(<FormAvulso produtos={[{ id: P, nome: "Blusa" }]} />);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Produto" }), P);
    await userEvent.click(screen.getByRole("button", { name: "Criar e escolher o vídeo" }));
    expect(JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)).toMatchObject({ produtoId: P });
  });
});

describe("vídeo único", () => {
  const unico = () => ({ ...novaSessaoUnica(roteiroExemplo(), curadoriaExemplo(), "tryon", Date.now()), id: "U1", produto_id: P }) as Sessao;
  const montar = () =>
    render(<Preparacao inicial={{ sessao: unico(), updatedAt: "v0" }} ctx={{ roteiro: roteiroExemplo(), curadoria: curadoriaExemplo() }} produto={{ nome: "Blusa", fotoUrl: null, curadoria: false }} podeEditar />);

  it("abre o formato com as cenas; editar uma cena muda o texto", async () => {
    montar();
    expect(screen.getByRole("heading", { name: "Provador / vestindo" })).toBeInTheDocument();
    expect(screen.getByText("Comece com a roupa do dia.")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Editar" })[1]);
    const campo = screen.getByLabelText("Cena 2");
    await userEvent.clear(campo);
    await userEvent.type(campo, "já com a peça, gira");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByText("já com a peça, gira")).toBeInTheDocument();
  });
  it("Começar a gravar leva ao roteiro com as cenas", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Começar a gravar" }));
    expect(screen.getByText("Cenas, nesta ordem")).toBeInTheDocument();
    expect(screen.getByText(/Gravando/)).toBeInTheDocument();
  });
});
