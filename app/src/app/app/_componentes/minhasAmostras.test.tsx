// 24: "Minhas amostras" no Estúdio — as amostras em aberto, com prazo, vídeo/live, o passo da curadoria e o "+".
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { situacoesDoProduto } from "@/lib/produtos/amostras";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
import { MinhasAmostras, type ItemAmostra } from "./MinhasAmostras";

const HOJE = "2026-12-18";
const P1 = "66666666-6666-4666-8666-666666666661";
const P2 = "66666666-6666-4666-8666-666666666662";
const [x1] = situacoesDoProduto([{ id: "a1", produtoId: P1, controle: "prazo", recebidoEm: "2026-12-06", prazoDias: 14 }], [], HOJE);
const [x2] = situacoesDoProduto([{ id: "a2", produtoId: P2, controle: "aguardando", recebidoEm: null, prazoDias: 14 }], [], HOJE);
const itens: ItemAmostra[] = [
  { produtoId: P1, nome: "Blusa morcego", foto: "/api/media/foto/f1", item: x1, passo: { rotulo: "Fazer curadoria", href: `/app/sessao/nova?produto=${P1}&ciclo=novo` } },
  { produtoId: P2, nome: "Saia", foto: null, item: x2, passo: { rotulo: "Em edição" } },
];
const produtos = [{ id: P1, nome: "Blusa morcego" }, { id: P2, nome: "Saia" }, { id: "66666666-6666-4666-8666-666666666663", nome: "Boné azul" }];
let f: ReturnType<typeof vi.fn>;
beforeEach(() => {
  f = vi.fn(async () => new Response(JSON.stringify({ ok: true, id: "n" }), { status: 200 }));
  vi.stubGlobal("fetch", f);
});
afterEach(() => vi.unstubAllGlobals());

describe("Minhas amostras (24)", () => {
  it("cada amostra em aberto com foto, nome, prazo e o passo", () => {
    render(<MinhasAmostras itens={itens} produtos={produtos} hoje={HOJE} podeEditar />);
    const card = screen.getByRole("region", { name: "Minhas amostras" });
    const linhas = within(card).getAllByRole("listitem");
    expect(linhas).toHaveLength(2);
    expect(within(linhas[0]).getByRole("link", { name: "Blusa morcego" })).toHaveAttribute("href", `/app/produtos/${P1}`);
    expect(linhas[0].querySelector("img")).toHaveAttribute("src", "/api/media/foto/f1");
    expect(within(linhas[0]).getByText("faltam 2 dias · 20/12")).toBeInTheDocument();
    expect(within(linhas[0]).getByRole("link", { name: "Fazer curadoria" })).toHaveAttribute("href", `/app/sessao/nova?produto=${P1}&ciclo=novo`);
    expect(within(linhas[0]).getByRole("button", { name: "Postei vídeo" })).toBeInTheDocument();
    expect(within(linhas[1]).getByText("ainda não recebi")).toBeInTheDocument();
    expect(within(linhas[1]).getByText("Em edição")).toBeInTheDocument();
  });
  it("+ escolhe o produto (pesquisando) e registra a amostra", async () => {
    render(<MinhasAmostras itens={itens} produtos={produtos} hoje={HOJE} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Adicionar amostra" }));
    const d = screen.getByRole("dialog");
    expect(within(d).getByRole("link", { name: "Produto novo" })).toHaveAttribute("href", "/app/produtos/novo");
    await userEvent.type(within(d).getByRole("searchbox"), "bone");
    expect(within(d).queryByRole("button", { name: "Saia" })).toBeNull();
    await userEvent.click(within(d).getByRole("button", { name: "Boné azul" }));
    await userEvent.click(within(d).getByRole("button", { name: "Pedi, ainda não chegou" }));
    expect(JSON.parse((f.mock.calls[0][1] as RequestInit).body as string)).toEqual({ acao: "nova", produtoId: "66666666-6666-4666-8666-666666666663", controle: "aguardando" });
  });
  it("vazio e mentora", () => {
    render(<MinhasAmostras itens={[]} produtos={produtos} hoje={HOJE} podeEditar={false} />);
    expect(screen.getByText("Nenhuma amostra esperando vídeo ou live.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Adicionar amostra" })).toBeNull();
  });
  it("29: Postei vídeo registra e mostra Desfazer, que apaga a entrega", async () => {
    f.mockImplementation(async () => new Response(JSON.stringify({ ok: true, entregaId: "e1" }), { status: 200 }));
    render(<MinhasAmostras itens={itens} produtos={produtos} hoje={HOJE} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Postei vídeo" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Vídeo registrado.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    expect(JSON.parse(f.mock.calls.at(-1)![1].body as string)).toEqual({ acao: "desfazer", entregaId: "e1" });
  });
  it("29: Desfazer que falha avisa", async () => {
    f.mockImplementationOnce(async () => new Response(JSON.stringify({ ok: true, entregaId: "e1" }), { status: 200 }));
    f.mockImplementationOnce(async () => new Response("{}", { status: 500 }));
    render(<MinhasAmostras itens={itens} produtos={produtos} hoje={HOJE} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Postei vídeo" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await userEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
    expect(await screen.findByText("Não deu para desfazer. Tente de novo.")).toBeInTheDocument();
  });
});
