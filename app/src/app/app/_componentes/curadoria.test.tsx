import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResumoSessao } from "@/lib/produtos/etapas";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }), usePathname: () => "/app" }));
import { CuradoriaEstudio } from "./CuradoriaEstudio";

let observado: ((e: { isIntersecting: boolean }[]) => void) | null = null;
class IOFalso {
  constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
    observado = cb;
  }
  observe() {}
  disconnect() {}
}

const s = (i: number, x: Partial<ResumoSessao> = {}): ResumoSessao => ({
  id: `s${i}`, produtoId: "p1", status: "gravando", criadaEm: `2026-11-${String(10 + (i % 18)).padStart(2, "0")}T12:00:00Z`, teste: false, naLixeira: false, tipo: "normal",
  andando: false, total: 0, pendentes: 0, aprovados: 0, postados: 0, ganchos: 16, ganchosFeitos: 4, ...x,
});
const nomes = { p1: "Regata" };

describe("Curadoria no Estúdio (09)", () => {
  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", IOFalso);
    observado = null;
  });
  it("título, contagem por etapa e o filtro Andando escondendo os finalizados", () => {
    const xs = [s(1, { status: "preparando" }), s(2, { status: "validado", total: 30, aprovados: 28, postados: 25 }), s(3, { status: "validando", total: 30, pendentes: 30 })];
    render(<CuradoriaEstudio podeEditar resumos={xs} nomes={nomes} />);
    expect(screen.getByRole("heading", { name: "Suas gravações" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Por etapa" })).toBeNull();
    expect(screen.getByRole("button", { name: "Curadoria · 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revisão · 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Andando" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("button", { name: /Regata/ })).toHaveLength(2);
    expect(screen.getByText("30 vídeos · 0 revisados")).toBeInTheDocument();
  });
  it("Finalizados mostra o placar na linha", async () => {
    render(<CuradoriaEstudio podeEditar resumos={[s(2, { status: "validado", total: 30, aprovados: 28, postados: 25 })]} nomes={nomes} />);
    await userEvent.click(screen.getByRole("button", { name: "Finalizados · 1" }));
    expect(screen.getByText("30 vídeos · faltam postar 3")).toBeInTheDocument();
  });
  it("mostra 20 e carrega mais 20 quando chega no fim da caixa", () => {
    render(<CuradoriaEstudio podeEditar resumos={Array.from({ length: 45 }, (_, i) => s(i))} nomes={nomes} />);
    expect(screen.getAllByRole("button", { name: /Regata/ })).toHaveLength(20);
    act(() => observado!([{ isIntersecting: true }]));
    expect(screen.getAllByRole("button", { name: /Regata/ })).toHaveLength(40);
    act(() => observado!([{ isIntersecting: true }]));
    expect(screen.getAllByRole("button", { name: /Regata/ })).toHaveLength(45);
  });
  it.each([
    [{ status: "preparando" }, "Continuar curadoria", "/app/sessao/s1"],
    [{ status: "gravando" }, "Gravar", "/app/sessao/s1"],
    [{ status: "bruto" }, "Enviar o bruto", "/app/sessao/s1"],
    [{ status: "gravado", andando: true }, "Ver andamento da edição", "/app/sessao/s1"],
    [{ status: "validando", total: 3, pendentes: 2 }, "Revisar", "/app/sessao/s1"],
    [{ status: "validado", total: 3, aprovados: 3, postados: 1 }, "Postar", "/app/acervo?parte=editados&sessao=s1&filtro=nao_postados"],
    [{ status: "validado", total: 3, aprovados: 3, postados: 3 }, "Ver vídeos", "/app/acervo?parte=editados&sessao=s1"],
  ] as const)("folha de %o: %s", async (x, botao, href) => {
    render(<CuradoriaEstudio podeEditar resumos={[s(1, x)]} nomes={nomes} />);
    await userEvent.click(screen.getByRole("button", { name: "Todos" }));
    await userEvent.click(screen.getByRole("button", { name: /Regata/ }));
    const folha = screen.getByRole("dialog");
    expect(within(folha).getByRole("list", { name: "Etapa" })).toBeInTheDocument();
    expect(within(folha).getByRole("link", { name: botao })).toHaveAttribute("href", href);
    expect(within(folha).getByRole("link", { name: "Ver produto" })).toHaveAttribute("href", "/app/produtos/p1");
  });
  it("11: mentora vê só Ver (mesmo destino) e Ver produto", async () => {
    render(<CuradoriaEstudio resumos={[s(1, { status: "validando", total: 3, pendentes: 2 })]} nomes={nomes} podeEditar={false} />);
    await userEvent.click(screen.getByRole("button", { name: /Regata/ }));
    const folha = screen.getByRole("dialog");
    expect(within(folha).queryByRole("link", { name: "Revisar" })).toBeNull();
    expect(within(folha).getByRole("link", { name: "Ver" })).toHaveAttribute("href", "/app/sessao/s1");
    expect(within(folha).getByRole("link", { name: "Ver produto" })).toBeInTheDocument();
  });
  it("sessões de teste só com a chave ligada", async () => {
    render(<CuradoriaEstudio podeEditar resumos={[s(1), s(2, { teste: true })]} nomes={nomes} />);
    expect(screen.getAllByRole("button", { name: /Regata/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Gravação · 1" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("switch", { name: "Mostrar sessões de teste" }));
    expect(screen.getAllByRole("button", { name: /Regata/ })).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Gravação · 2" })).toBeInTheDocument();
  });
});
