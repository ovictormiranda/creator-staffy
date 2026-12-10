import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { curadoriaExemplo, roteiroExemplo } from "@/lib/preparacao/__dourado__/fixtures";
import { novaSessao } from "@/lib/preparacao/sessao";
import type { Sessao } from "@/lib/preparacao/tipos";
import { Preparacao } from "./Preparacao";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));

const S = "44444444-4444-4444-8444-444444444444";
const ctx = { roteiro: roteiroExemplo(), curadoria: curadoriaExemplo() };
const produto = { nome: "Blusa canelada", fotoUrl: null, curadoria: true };
const sessao = (extra: Partial<Sessao> = {}): Sessao => ({ ...novaSessao(roteiroExemplo(), Date.now() - 65_000), id: S, tipo: "normal", produto_id: "p", ...extra }) as Sessao;
const montar = (s: Sessao, podeEditar = true) => render(<Preparacao inicial={{ sessao: s, updatedAt: "v0" }} ctx={ctx} produto={produto} podeEditar={podeEditar} />);

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ updated_at: "v1" }), { status: 200 })));
});

describe("17: Salvo some (S4)", () => {
  it("salvo some depois de 2 s", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      montar(sessao());
      const st = document.querySelector(".prep-salvo")!;
      expect(st.textContent).toBe("Salvo");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2100);
      });
      expect(document.querySelector(".prep-salvo")!.textContent).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Preparacao", () => {
  it("sessão nova mostra o plano pronto e Começar a gravar", () => {
    montar(sessao());
    expect(screen.getByRole("heading", { name: "Blusa canelada" })).toBeInTheDocument();
    expect(screen.getByText("30 vídeos")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Começar a gravar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mudar o plano" })).toBeInTheDocument();
    expect(screen.queryByText(/Curadoria \d+:\d\d/)).toBeNull(); // 17 (S2): sem relógio no roteiro
    expect(screen.getByText("★ curadoria profunda")).toBeInTheDocument();
  });

  it("começar sem cenário (sessão antiga, sem padrão) abre Mudar o plano com o aviso", async () => {
    const u = userEvent.setup();
    montar(sessao({ cen: null, modo: null }));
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

  it("finalizar válido mostra Curadoria concluída; Voltar e ajustar volta ao plano", async () => {
    const u = userEvent.setup();
    montar(sessao({ cen: 2, modo: "mesmo" }));
    await u.click(screen.getByRole("button", { name: "Começar a gravar" }));
    // 26: sem conferência, pergunta uma vez (nunca trava)
    expect(screen.getByRole("dialog", { name: "Quer conferir o roteiro antes de gravar?" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Gravar assim mesmo" }));
    expect(screen.getByRole("heading", { name: "Curadoria pronta" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Como você vai gravar?" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Voltar e ajustar" }));
    expect(screen.getByRole("button", { name: "Começar a gravar" })).toBeInTheDocument();
    // roteiro igual: não pergunta de novo
    await u.click(screen.getByRole("button", { name: "Começar a gravar" }));
    expect(screen.queryByRole("dialog", { name: "Quer conferir o roteiro antes de gravar?" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Curadoria pronta" })).toBeInTheDocument();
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

  it("sessão já pronta abre em Curadoria concluída", () => {
    montar(sessao({ cen: 2, status: "pronto", prep_fim: Date.now() }));
    expect(screen.getByRole("heading", { name: "Curadoria pronta" })).toBeInTheDocument();
  });
});

describe("re-edição (07h)", () => {
  const job = { status: "processando", etapa: "montar", progresso: { pct: 40 }, iniciadoEm: new Date().toISOString(), proximaEm: null, prontos: 0, sinalEm: new Date().toISOString(), agoraIso: new Date().toISOString() };
  const videos = [{ id: "v1", n: 1, nome: null, status: "aprovado" as const, motivo: null, fala: null, duracaoS: 20, temArquivo: true, temCapa: false, textos: {} }];
  const detalhes = { job: null, brutos: [], detalhe: "Montagem: aleatório" };
  const edicoes = [{ chave: "j1", numero: 1, rotulo: "Edição 1" }];
  it("12: com a Edição 2 andando, a revisão da Edição 1 continua e a Edição 2 vem num bloco separado", () => {
    render(<Preparacao inicial={{ sessao: sessao({ status: "gravado" }), updatedAt: "v0" }} ctx={ctx} produto={produto} podeEditar videos={videos} job={{ ...job, nivel: "pro_max" }} edicoes={edicoes} edicaoAtual="j1" />);
    const bloco = screen.getByRole("region", { name: "Edição 2 · PRO MAX" });
    expect(within(bloco).getByText("Editando seus vídeos")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Iniciar revisão" })).toBeInTheDocument();
  });
  it("12: Edição 2 parou sem vídeo: a ajuda fica no bloco dela e a revisão da Edição 1 continua", () => {
    const ajuda = { ...job, status: "precisa_ajuda", prontos: 0, nivel: "pro_max" as const };
    render(<Preparacao inicial={{ sessao: sessao({ status: "gravado" }), updatedAt: "v0" }} ctx={ctx} produto={produto} podeEditar videos={videos} job={ajuda} detalhes={detalhes} edicoes={edicoes} edicaoAtual="j1" />);
    const bloco = screen.getByRole("region", { name: "Edição 2 · PRO MAX" });
    expect(within(bloco).getByText("Precisa de ajuda")).toBeInTheDocument();
    expect(within(bloco).getByText("Detalhes técnicos")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Iniciar revisão" })).toBeInTheDocument();
  });
  it("12: sem edição anterior com vídeo, a primeira edição parada continua na tela inteira de ajuda", () => {
    const ajuda = { ...job, status: "precisa_ajuda", prontos: 0 };
    render(<Preparacao inicial={{ sessao: sessao({ status: "gravado" }), updatedAt: "v0" }} ctx={ctx} produto={produto} podeEditar videos={[]} job={ajuda} detalhes={detalhes} />);
    expect(screen.getByRole("heading", { name: "Mandado para edição" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /Edição 2/ })).toBeNull();
  });
  it("13: a edição do Mac é a mais nova; a PRO MAX parada continua no bloco dela e a revisão segue", () => {
    const pronto = { ...job, status: "pronto", prontos: 22, nivel: "pro_max" as const };
    const eds = [{ chave: "j1", numero: 1, rotulo: "Edição 1" }, { chave: "j3", numero: 3, rotulo: "Edição 3 · PRO MAX pelo Mac" }];
    render(<Preparacao inicial={{ sessao: sessao({ status: "gravado" }), updatedAt: "v0" }} ctx={ctx} produto={produto} podeEditar videos={videos} job={pronto} edicoes={eds} edicaoAtual="j3" paradas={[{ id: "j2", numero: 2, status: "precisa_ajuda", nivel: "pro_max" }]} />);
    const bloco = screen.getByRole("region", { name: "Edição 2 · PRO MAX" });
    expect(within(bloco).getByText("Precisa de ajuda")).toBeInTheDocument();
    expect(screen.getByText("Edição 3 · PRO MAX pelo Mac")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver Edição 1" })).toHaveAttribute("href", "?edicao=j1");
    expect(screen.getByRole("button", { name: "Iniciar revisão" })).toBeInTheDocument();
  });
  it("detalhes técnicos só quando vierem (operador)", () => {
    const { unmount } = render(<Preparacao inicial={{ sessao: sessao({ status: "gravado" }), updatedAt: "v0" }} ctx={ctx} produto={produto} podeEditar videos={[]} job={job} detalhes={detalhes} />);
    expect(screen.getByText("Detalhes técnicos")).toBeInTheDocument();
    unmount();
    render(<Preparacao inicial={{ sessao: sessao({ status: "gravado" }), updatedAt: "v0" }} ctx={ctx} produto={produto} podeEditar videos={[]} job={job} />);
    expect(screen.queryByText("Detalhes técnicos")).not.toBeInTheDocument();
  });
});
