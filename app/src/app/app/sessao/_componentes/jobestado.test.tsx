import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
import { Mandado } from "./Mandado";
import type { Sessao } from "@/lib/preparacao/tipos";

const sessao = { id: "s1", status: "gravado" } as unknown as Sessao;
const AGORA = "2026-12-04T15:00:00Z";
const editando = { status: "processando", etapa: "montar", progresso: { etapa: "montar", feito: 12, total: 28, pct: 45, previsto_s: 1140 }, iniciadoEm: "2026-12-04T14:53:00Z", sinalEm: AGORA, agoraIso: AGORA };

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ brutos: [] }), { status: 200 })));
});

describe("barra de progresso da edição", () => {
  it("minimizada mostra só a porcentagem; tocando abre as etapas", async () => {
    render(<Mandado sessao={sessao} podeEditar aoAdicionar={vi.fn()} job={editando} />);
    const topo = screen.getByRole("button", { name: /Editando seus vídeos/ });
    expect(topo).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("45%")).toBeInTheDocument();
    expect(screen.queryByText("Editando os vídeos")).toBeNull();
    await userEvent.click(topo);
    expect(topo).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Editando os vídeos")).toBeInTheDocument();
    expect(screen.getByText("· 12 de 28")).toBeInTheDocument();
    expect(screen.getByText("Editando há 7 min")).toBeInTheDocument();
    expect(screen.getByText(/Leva uns 19 minutos/)).toBeInTheDocument();
  });

  it("com a edição andando some o Adicionar outro arquivo", () => {
    render(<Mandado sessao={sessao} podeEditar aoAdicionar={vi.fn()} job={editando} />);
    expect(screen.queryByRole("button", { name: "Adicionar outro arquivo" })).toBeNull();
  });

  it("na fila com o Mac desligado explica que não precisa fazer nada", () => {
    render(<Mandado sessao={sessao} podeEditar aoAdicionar={vi.fn()} job={{ status: "na_fila", etapa: null, sinalEm: null, agoraIso: AGORA }} />);
    expect(screen.getByText("Na fila")).toBeInTheDocument();
    expect(screen.getByText(/Você não precisa fazer nada/)).toBeInTheDocument();
  });

  it("precisa de ajuda: não precisa enviar de novo", () => {
    render(<Mandado sessao={sessao} podeEditar aoAdicionar={vi.fn()} job={{ status: "precisa_ajuda", etapa: null, prontos: 0, sinalEm: null, agoraIso: AGORA }} />);
    expect(screen.getByText("Precisa de ajuda")).toBeInTheDocument();
    expect(screen.getByText(/Não precisa enviar de novo/)).toBeInTheDocument();
  });
});
