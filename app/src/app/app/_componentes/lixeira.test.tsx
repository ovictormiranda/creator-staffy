// 20: excluir produtos e gravações (arrastar ou botão), confirmar digitando e desfazer.
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResumoSessao } from "@/lib/produtos/etapas";
import type { ProdutoDaLista } from "@/lib/produtos/lista";

const nav = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => "/app" }));
import { ProdutosCliente } from "../produtos/_componentes/ProdutosCliente";
import { CuradoriaEstudio } from "./CuradoriaEstudio";

const fetchMock = vi.fn<(u: string, i?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 300, height: 60, top: 0, left: 0, right: 300, bottom: 60, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
});
afterEach(() => vi.restoreAllMocks());

const arrastar = (el: Element, dx: number) => {
  fireEvent.pointerDown(el, { pointerId: 1, clientX: 250, clientY: 30, button: 0 });
  fireEvent.pointerMove(el, { pointerId: 1, clientX: 250 + dx / 2, clientY: 30 });
  fireEvent.pointerMove(el, { pointerId: 1, clientX: 250 + dx, clientY: 30 });
  fireEvent.pointerUp(el, { pointerId: 1, clientX: 250 + dx, clientY: 30 });
};
const corpo = (i: number) => JSON.parse(String(fetchMock.mock.calls[i][1]?.body));
const produto = (x: Partial<ProdutoDaLista>): ProdutoDaLista => ({ id: "p", nome: "P", nicho: "Moda", fotoUrl: null, etapa: "para_gravar", selo: "Para gravar", resumo: "", criadoEm: "2026-12-01T00:00:00Z", ...x });
const sessao = (i: number, x: Partial<ResumoSessao> = {}): ResumoSessao => ({
  id: `s${i}`, produtoId: "p1", status: "preparando", criadaEm: "2026-12-01T12:00:00Z", teste: false, naLixeira: false, tipo: "normal",
  andando: false, total: 0, pendentes: 0, aprovados: 0, postados: 0, ganchos: 16, ganchosFeitos: 0, ...x,
});
const confirmar = async (u: ReturnType<typeof userEvent.setup>) => {
  const d = await screen.findByRole("dialog");
  await u.type(within(d).getByLabelText("Digite excluir para confirmar"), "excluir");
  await u.click(within(d).getByRole("button", { name: "Excluir" }));
};

describe("excluir (20)", () => {
  it("arrastar produto e confirmar exclui e mostra Desfazer", async () => {
    const u = userEvent.setup();
    render(<ProdutosCliente produtos={[produto({ id: "a", nome: "Regata" }), produto({ id: "b", nome: "Blusa" })]} podeEditar />);
    arrastar(screen.getByText("Regata").closest(".lin-arr-frente")!, -200);
    expect(await screen.findByRole("dialog")).toHaveTextContent("Excluir “Regata”?");
    await confirmar(u);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/lixeira");
    expect(corpo(0)).toEqual({ acao: "excluir", tipo: "produto", id: "a" });
    expect(screen.queryByText("Regata")).not.toBeInTheDocument();
    expect(screen.getByText("Foi para a lixeira.")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Desfazer" }));
    expect(corpo(1)).toEqual({ acao: "restaurar", tipo: "produto", id: "a" });
    expect(await screen.findByText("Regata")).toBeInTheDocument();
  });
  it("gravação em edição: a lixeira aparece apagada com o motivo", () => {
    render(<CuradoriaEstudio podeEditar resumos={[sessao(1, { status: "gravado", andando: true })]} nomes={{ p1: "Regata" }} />);
    arrastar(screen.getByText("Regata").closest(".lin-arr-frente")!, -200);
    expect(screen.getByRole("button", { name: "Espere a edição terminar" })).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("excluir gravação pela folha", async () => {
    const u = userEvent.setup();
    render(<CuradoriaEstudio podeEditar resumos={[sessao(1)]} nomes={{ p1: "Regata" }} />);
    await u.click(screen.getByText("Regata"));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Excluir gravação" }));
    await confirmar(u);
    expect(corpo(0)).toEqual({ acao: "excluir", tipo: "sessao", id: "s1" });
  });
  it("edição andando no servidor: avisa e devolve o item", async () => {
    const u = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ erro: "edicao_andando" }), { status: 409 }));
    render(<ProdutosCliente produtos={[produto({ id: "a", nome: "Regata" })]} podeEditar />);
    arrastar(screen.getByText("Regata").closest(".lin-arr-frente")!, -200);
    await confirmar(u);
    expect(await screen.findByText("Espere a edição terminar.")).toBeInTheDocument();
    expect(screen.getByText("Regata")).toBeInTheDocument();
  });
  it("mentora: sem gesto nem botão", async () => {
    const u = userEvent.setup();
    render(<CuradoriaEstudio podeEditar={false} resumos={[sessao(1)]} nomes={{ p1: "Regata" }} />);
    expect(screen.getByText("Regata").closest(".lin-arr-frente")).toBeNull();
    await u.click(screen.getByText("Regata"));
    expect(within(await screen.findByRole("dialog")).queryByRole("button", { name: "Excluir gravação" })).toBeNull();
  });
});
