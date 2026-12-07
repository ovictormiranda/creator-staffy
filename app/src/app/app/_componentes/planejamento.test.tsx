// 21: "O que vem a seguir" — lista única, botão do próximo passo, adicionar (um com confirmação ou vários), remover arrastando.
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Planejamento, type ItemPlanejamento } from "./Planejamento";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

const itens: ItemPlanejamento[] = [
  { id: "ia", sessaoId: null, produtoId: "a", nome: "Regata", foto: "/api/media/foto/fa", passo: { passo: "curadoria", rotulo: "Fazer curadoria", href: "/app/sessao/nova?produto=a&ciclo=novo" } },
  { id: "ib", sessaoId: null, produtoId: "b", nome: "Bermuda", foto: null, passo: { passo: "editando", rotulo: "Em edição" } },
  { id: "ic", sessaoId: "s3", produtoId: "c", nome: "Tênis", foto: null, passo: { passo: "revisar", rotulo: "Iniciar revisão", href: "/app/sessao/s3" } },
];
const produtos = [
  { id: "a", nome: "Regata" },
  { id: "b", nome: "Bermuda" },
  { id: "c", nome: "Tênis" },
  { id: "d", nome: "Boné azul" },
  { id: "e", nome: "Garrafa" },
];
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 300, height: 60, top: 0, left: 0, right: 300, bottom: 60, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  refresh.mockReset();
});
const corpo = (i = 0) => JSON.parse((fetchMock.mock.calls[i][1] as RequestInit).body as string);

describe("Planejamento (21)", () => {
  it("mostra a lista na ordem com o botão de cada passo", () => {
    render(<Planejamento itens={itens} produtos={produtos} podeEditar />);
    const card = screen.getByRole("region", { name: "O que vem a seguir" });
    const linhas = within(card).getAllByRole("listitem");
    expect(linhas.map((l) => within(l).getByText(/Regata|Bermuda|Tênis/).textContent)).toEqual(["Regata", "Bermuda", "Tênis"]);
    expect(within(card).getByRole("link", { name: "Fazer curadoria" })).toHaveAttribute("href", "/app/sessao/nova?produto=a&ciclo=novo");
    // 24: foto do produto (a mesma da página do produto)
    expect(linhas[0].querySelector("img")).toHaveAttribute("src", "/api/media/foto/fa");
    expect(within(card).getByRole("link", { name: "Iniciar revisão" })).toHaveAttribute("href", "/app/sessao/s3");
    expect(within(card).getByText("Em edição")).toBeInTheDocument();
    expect(within(card).queryByRole("link", { name: "Em edição" })).toBeNull();
  });
  it("vazia: convite para adicionar", () => {
    render(<Planejamento itens={[]} produtos={produtos} podeEditar />);
    expect(screen.getByText("Nada planejado ainda.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adicionar produtos" })).toBeInTheDocument();
  });
  it("mentora só vê: sem adicionar e sem alça", () => {
    render(<Planejamento itens={itens} produtos={produtos} podeEditar={false} />);
    expect(screen.queryByRole("button", { name: "Adicionar produtos" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Mover/ })).toBeNull();
  });
  it("reordenar pelo teclado grava a nova ordem", async () => {
    render(<Planejamento itens={itens} produtos={produtos} podeEditar />);
    screen.getByRole("button", { name: "Mover Tênis" }).focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(corpo()).toEqual({ acao: "ordenar", itemIds: ["ia", "ic", "ib"] });
  });
  it("arrastar para a esquerda remove da lista", async () => {
    render(<Planejamento itens={itens} produtos={produtos} podeEditar />);
    const frente = screen.getByText("Regata").closest(".lin-arr-frente")!;
    fireEvent.pointerDown(frente, { pointerId: 1, clientX: 250, clientY: 30, button: 0 });
    fireEvent.pointerMove(frente, { pointerId: 1, clientX: 160, clientY: 30 });
    fireEvent.pointerMove(frente, { pointerId: 1, clientX: 70, clientY: 30 });
    fireEvent.pointerUp(frente, { pointerId: 1, clientX: 70, clientY: 30 });
    expect(corpo()).toEqual({ acao: "remover", itemId: "ia" });
    expect(screen.queryByText("Regata")).toBeNull();
  });
});

describe("Planejamento: remover sem arrastar e desfazer (21)", () => {
  it("botão Remover tira da lista; Desfazer devolve na mesma posição", async () => {
    render(<Planejamento itens={itens} produtos={produtos} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Remover Bermuda" }));
    expect(corpo()).toEqual({ acao: "remover", itemId: "ib" });
    expect(screen.queryByText("Bermuda")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    expect(corpo(1)).toEqual({ acao: "voltar", itemId: "ib", produtoId: "b", sessaoId: null });
    expect(corpo(2)).toEqual({ acao: "ordenar", itemIds: ["ia", "ib", "ic"] });
    expect(screen.getByText("Bermuda")).toBeInTheDocument();
  });
  it("mentora não vê Remover", () => {
    render(<Planejamento itens={itens} produtos={produtos} podeEditar={false} />);
    expect(screen.queryByRole("button", { name: /^Remover/ })).toBeNull();
  });
});

describe("SeletorProdutos (21)", () => {
  const abrir = async () => {
    render(<Planejamento itens={itens} produtos={produtos} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Adicionar produtos" }));
    return screen.getByRole("dialog");
  };
  it("pesquisa; quem já está na lista pode entrar de novo (outro ciclo)", async () => {
    const d = await abrir();
    expect(within(d).getByRole("checkbox", { name: /Regata/ })).toBeEnabled();
    expect(within(d).getAllByText("já está no planejamento")).toHaveLength(3);
    await userEvent.type(within(d).getByRole("searchbox"), "bone");
    expect(within(d).getByText("Boné azul")).toBeInTheDocument();
    expect(within(d).queryByText("Garrafa")).toBeNull();
  });
  it("tocar no nome pede confirmação e adiciona um", async () => {
    const d = await abrir();
    await userEvent.click(within(d).getByRole("button", { name: "Garrafa" }));
    expect(screen.getByText("Adicionar “Garrafa” ao planejamento?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(corpo()).toEqual({ acao: "adicionar", produtoIds: ["e"] });
    expect(refresh).toHaveBeenCalled();
  });
  it("marcar vários adiciona de uma vez", async () => {
    const d = await abrir();
    await userEvent.click(within(d).getByRole("checkbox", { name: /Boné azul/ }));
    await userEvent.click(within(d).getByRole("checkbox", { name: /Garrafa/ }));
    await userEvent.click(within(d).getByRole("button", { name: "Adicionar 2 ao planejamento" }));
    expect(corpo()).toEqual({ acao: "adicionar", produtoIds: ["d", "e"] });
  });
});
