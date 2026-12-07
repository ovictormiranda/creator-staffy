import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { situacoesDoProduto, type AmostraBase, type Entrega } from "@/lib/produtos/amostras";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
import { SecaoAmostra, type DadosAmostras } from "./SecaoAmostra";

const P = "66666666-6666-4666-8666-666666666666";
const A1 = "88888888-8888-4888-8888-888888888881";
const A2 = "88888888-8888-4888-8888-888888888882";
const HOJE = "2026-12-18";
const am = (id: string, x: Partial<AmostraBase> = {}) => ({ id, produtoId: P, controle: "prazo" as const, recebidoEm: "2026-12-06", prazoDias: 14, ...x });
function dados(amostras: (AmostraBase & { id: string })[], entregas: Entrega[] = []): DadosAmostras {
  return { produtoId: P, hoje: HOJE, amostras: situacoesDoProduto(amostras, entregas, HOJE) };
}
const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
const corpo = (f: ReturnType<typeof vi.fn>, i = 0) => JSON.parse((f.mock.calls[i] as unknown as [string, RequestInit])[1].body as string);

describe("seção Amostras (16/24)", () => {
  beforeEach(() => refresh.mockClear());
  afterEach(() => vi.unstubAllGlobals());
  it("cada amostra com o seu prazo", () => {
    render(<SecaoAmostra dados={dados([am(A1), am(A2, { controle: "aguardando", recebidoEm: null })])} podeEditar />);
    const blocos = screen.getAllByRole("group", { name: /^Amostra/ });
    expect(blocos).toHaveLength(2);
    expect(within(blocos[0]).getByText("faltam 2 dias · 20/12").closest("[data-tom]")).toHaveAttribute("data-tom", "laranja");
    expect(within(blocos[0]).getByText(/Recebida em 06\/12/)).toBeInTheDocument();
    expect(within(blocos[1]).getByText("ainda não recebi")).toBeInTheDocument();
  });
  it("Postei vídeo entrega naquela amostra", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    render(<SecaoAmostra dados={dados([am(A1)])} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Postei vídeo" }));
    expect(screen.getByLabelText("Quando")).toHaveValue(HOJE);
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(corpo(f)).toEqual({ acao: "entregar", produtoId: P, amostraId: A1, tipo: "video", feitoEm: HOJE });
    expect(refresh).toHaveBeenCalled();
  });
  it("aguardando: Recebi pede a data e muda aquela amostra", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    render(<SecaoAmostra dados={dados([am(A2, { controle: "aguardando", recebidoEm: null })])} podeEditar />);
    expect(screen.queryByRole("button", { name: "Postei vídeo" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Recebi" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(corpo(f)).toEqual({ acao: "mudar", amostraId: A2, controle: "prazo", recebidoEm: HOJE });
  });
  it("entrega do app sem desfazer; manual com desfazer", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    const E = "77777777-7777-4777-8777-777777777777";
    render(<SecaoAmostra dados={dados([am(A1)], [{ id: "v1", tipo: "video", feitoEm: "2026-12-09", origem: "app" }, { id: E, tipo: "live", feitoEm: "2026-12-10", origem: "manual", amostraId: A1 }])} podeEditar />);
    expect(screen.getAllByRole("button", { name: /Desfazer/ })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Desfazer live de 10/12" }));
    expect(corpo(f)).toEqual({ acao: "desfazer", entregaId: E });
  });
  it("Registrar amostra: pedi (aguardando) ou recebi com data", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    render(<SecaoAmostra dados={dados([])} podeEditar />);
    expect(screen.getByText("Nenhuma amostra deste produto.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Registrar amostra" }));
    await userEvent.click(screen.getByRole("button", { name: "Pedi, ainda não chegou" }));
    expect(corpo(f)).toEqual({ acao: "nova", produtoId: P, controle: "aguardando" });
    await userEvent.click(screen.getByRole("button", { name: "Registrar amostra" }));
    await userEvent.click(screen.getByRole("button", { name: "Já recebi" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(corpo(f, 1)).toEqual({ acao: "nova", produtoId: P, controle: "prazo", recebidoEm: HOJE });
  });
  it("Mudar: corrigir data, ainda não recebi e remover", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    render(<SecaoAmostra dados={dados([am(A1)])} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Mudar" }));
    for (const n of ["Corrigir data de recebimento", "Ainda não recebi", "Remover amostra"]) expect(screen.getByRole("button", { name: n })).toHaveClass("cs-btn-secondary");
    await userEvent.click(screen.getByRole("button", { name: "Remover amostra" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar remoção" }));
    expect(corpo(f)).toEqual({ acao: "remover", amostraId: A1 });
  });
  it("data do vídeo não pode ser antes do recebimento; erro do servidor aparece", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ erro: "data_invalida" }), { status: 400 }));
    vi.stubGlobal("fetch", f);
    render(<SecaoAmostra dados={dados([am(A1)])} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Fiz live" }));
    expect(screen.getByLabelText("Quando")).toHaveAttribute("min", "2026-12-06");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("A data não pode ser depois de hoje.")).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });
  it("sem escrita não mostra botões", () => {
    render(<SecaoAmostra dados={dados([am(A1)])} podeEditar={false} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("faltam 2 dias · 20/12")).toBeInTheDocument();
  });
});
