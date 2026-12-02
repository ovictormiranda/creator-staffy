import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { curadoriaExemplo, roteiroExemplo } from "@/lib/preparacao/__dourado__/fixtures";
import { novaSessao } from "@/lib/preparacao/sessao";
import type { Sessao } from "@/lib/preparacao/tipos";
import { Preparacao } from "./Preparacao";

const S = "44444444-4444-4444-8444-444444444444";
const ctx = { roteiro: roteiroExemplo(), curadoria: curadoriaExemplo() };
const produto = { nome: "Blusa canelada", fotoUrl: null, curadoria: true };
const sessao = (extra: Partial<Sessao> = {}): Sessao => ({ ...novaSessao(roteiroExemplo(), Date.now() - 65_000), id: S, tipo: "normal", produto_id: "p", ...extra }) as Sessao;
const montar = (s: Sessao, podeEditar = true) => render(<Preparacao inicial={{ sessao: s, updatedAt: "v0" }} ctx={ctx} produto={produto} podeEditar={podeEditar} />);

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ updated_at: "v1" }), { status: 200 })));
});

describe("Preparacao", () => {
  it("sessão nova mostra o plano pronto e Começar a gravar", () => {
    montar(sessao());
    expect(screen.getByRole("heading", { name: "Blusa canelada" })).toBeInTheDocument();
    expect(screen.getByText("30 vídeos")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Começar a gravar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mudar o plano" })).toBeInTheDocument();
    expect(screen.getByText(/Preparando 1:0\d/)).toBeInTheDocument();
  });

  it("começar sem cenário abre Mudar o plano com o aviso", async () => {
    const u = userEvent.setup();
    montar(sessao());
    await u.click(screen.getByRole("button", { name: "Começar a gravar" }));
    const quadro = await screen.findByRole("dialog", { name: "Mudar o plano" });
    expect(within(quadro).getByText("Escolha quantos cenários você vai gravar.")).toBeInTheDocument();
  });

  it("escolher 3 cenários e 34 vídeos muda o resumo na hora", async () => {
    const u = userEvent.setup();
    montar(sessao());
    await u.click(screen.getByRole("button", { name: "Mudar o plano" }));
    const quadro = await screen.findByRole("dialog", { name: "Mudar o plano" });
    await u.click(within(within(quadro).getByRole("group", { name: "Cenários" })).getByRole("button", { name: "3" }));
    await u.click(within(within(quadro).getByRole("group", { name: "Quantidade de vídeos" })).getByRole("button", { name: "34" }));
    expect(within(quadro).getByText(/Resultado: 34 vídeos, gravando 17 ganchos/)).toBeInTheDocument();
    await u.click(within(quadro).getByRole("button", { name: "Usar este plano" }));
    expect(screen.getByText("34 vídeos")).toBeInTheDocument();
    expect(screen.getByText("cenários").parentElement).toHaveTextContent("cenários 3");
  });

  it("finalizar válido mostra Preparação concluída; Voltar e ajustar volta ao plano", async () => {
    const u = userEvent.setup();
    montar(sessao({ cen: 2, modo: "mesmo" }));
    await u.click(screen.getByRole("button", { name: "Começar a gravar" }));
    expect(screen.getByRole("heading", { name: /Preparação concluída em \d+:\d\d/ })).toBeInTheDocument();
    expect(screen.getByText("A gravação com teleprompter chega na próxima versão.")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Voltar e ajustar" }));
    expect(screen.getByRole("button", { name: "Começar a gravar" })).toBeInTheDocument();
  });

  it("mentora vê o plano sem botões de ação e não salva", () => {
    montar(sessao(), false);
    expect(screen.getByText("30 vídeos")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Começar a gravar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mudar o plano" })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sessão importada sem cenários mostra os cantos A, B e C", () => {
    const s = sessao({ cen_req: undefined, cen: null });
    delete s.corpo;
    delete s.nvid;
    montar(s);
    expect(screen.getByText("Canto A, Canto B e Canto C")).toBeInTheDocument();
  });

  it("sessão já pronta abre em Preparação concluída", () => {
    montar(sessao({ cen: 2, status: "pronto", prep_fim: Date.now() }));
    expect(screen.getByRole("heading", { name: /Preparação concluída/ })).toBeInTheDocument();
  });
});
