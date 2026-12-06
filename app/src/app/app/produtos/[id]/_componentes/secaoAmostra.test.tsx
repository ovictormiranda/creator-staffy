import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { situacaoAmostra, type AmostraBase, type Entrega } from "@/lib/produtos/amostras";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
import { SecaoAmostra, type DadosAmostra } from "./SecaoAmostra";

const P = "66666666-6666-4666-8666-666666666666";
const HOJE = "2026-12-18";
function dados(base: Partial<AmostraBase> | null, entregas: Entrega[] = []): DadosAmostra {
  const a: AmostraBase | null = base ? { produtoId: P, controle: "prazo", recebidoEm: "2026-12-06", prazoDias: 14, ...base } : null;
  return { produtoId: P, controle: a?.controle ?? "antigo", recebidoEm: a?.recebidoEm ?? null, situacao: situacaoAmostra(a, entregas, HOJE), entregas, hoje: HOJE };
}
const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200 });

describe("seção Amostra (16)", () => {
  beforeEach(() => refresh.mockClear());
  afterEach(() => vi.unstubAllGlobals());
  it("mostra faltam 2 dias em laranja", () => {
    render(<SecaoAmostra dados={dados({})} podeEditar />);
    const selo = screen.getByText("faltam 2 dias · 20/12");
    expect(selo.closest("[data-tom]")).toHaveAttribute("data-tom", "laranja");
    expect(screen.getByText(/Recebida em 06\/12/)).toBeInTheDocument();
  });
  it("Postei vídeo manda entregar com hoje", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    render(<SecaoAmostra dados={dados({})} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Postei vídeo" }));
    expect(screen.getByLabelText("Quando")).toHaveValue(HOJE);
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ acao: "entregar", produtoId: P, tipo: "video", feitoEm: HOJE });
    expect(refresh).toHaveBeenCalled();
  });
  it("entrega do app aparece sem desfazer; manual com desfazer", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    render(
      <SecaoAmostra
        dados={dados({}, [
          { id: "v1", tipo: "video", feitoEm: "2026-12-09", origem: "app" },
          { id: "77777777-7777-4777-8777-777777777777", tipo: "live", feitoEm: "2026-12-10", origem: "manual" },
        ])}
        podeEditar
      />,
    );
    expect(screen.getByText("vídeo em 09/12 (3 dias)")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Desfazer/ })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Desfazer live de 10/12" }));
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ acao: "desfazer", entregaId: "77777777-7777-4777-8777-777777777777" });
  });
  it("antigo sem botões de entrega; trocar para Recebi pede a data", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    render(<SecaoAmostra dados={dados(null)} podeEditar />);
    expect(screen.queryByRole("button", { name: "Postei vídeo" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Recebi" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Mudar situação" }));
    await userEvent.click(screen.getByRole("button", { name: "Recebi" }));
    expect(screen.getByLabelText("Recebi em")).toHaveValue(HOJE);
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ acao: "definir", produtoId: P, controle: "prazo", recebidoEm: HOJE });
  });
  it("Amostra: botão Mudar situação abre as 3 opções, com contorno", async () => {
    render(<SecaoAmostra dados={dados({})} podeEditar />);
    const b = screen.getByRole("button", { name: "Mudar situação" });
    expect(b).toHaveClass("cs-btn-secondary");
    await userEvent.click(b);
    for (const n of ["Corrigir data de recebimento", "Ainda não recebi", "Produto antigo"]) expect(screen.getByRole("button", { name: n })).toHaveClass("cs-btn-secondary");
  });
  it("voltar para Recebi traz a data que já tinha", async () => {
    render(<SecaoAmostra dados={dados({ controle: "aguardando", recebidoEm: "2026-12-06" })} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Mudar situação" }));
    await userEvent.click(screen.getByRole("button", { name: "Recebi" }));
    expect(screen.getByLabelText("Recebi em")).toHaveValue("2026-12-06");
  });
  it("data do vídeo não pode ser antes do recebimento", async () => {
    render(<SecaoAmostra dados={dados({})} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Postei vídeo" }));
    expect(screen.getByLabelText("Quando")).toHaveAttribute("min", "2026-12-06");
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    const campo = screen.getByLabelText("Quando");
    await userEvent.clear(campo);
    await userEvent.type(campo, "2026-12-01");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByText("A data não pode ser antes do recebimento.")).toBeInTheDocument();
    expect(f).not.toHaveBeenCalled();
  });
  it("erro do servidor aparece e não recarrega", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ erro: "data_invalida" }), { status: 400 })));
    render(<SecaoAmostra dados={dados({})} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Fiz live" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("A data não pode ser depois de hoje.")).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });
  it("sem escrita não mostra botões", () => {
    render(<SecaoAmostra dados={dados({})} podeEditar={false} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("faltam 2 dias · 20/12")).toBeInTheDocument();
  });
});
