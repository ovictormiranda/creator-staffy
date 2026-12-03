import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
import { Mandado } from "./Mandado";
import type { Sessao } from "@/lib/preparacao/tipos";

const sessao = { id: "s1", status: "gravado" } as unknown as Sessao;
const AGORA = "2026-12-04T15:00:00Z";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ brutos: [] }), { status: 200 })));
});

describe("Mandado com a edição automática", () => {
  it("na fila com o Mac desligado explica", () => {
    render(<Mandado sessao={sessao} podeEditar aoAdicionar={vi.fn()} job={{ status: "na_fila", etapa: null, sinalEm: null, agoraIso: AGORA }} />);
    expect(screen.getByText("Na fila")).toBeInTheDocument();
    expect(screen.getByText(/computador do Victor está desligado/)).toBeInTheDocument();
  });
  it("editando mostra a etapa", () => {
    render(<Mandado sessao={sessao} podeEditar aoAdicionar={vi.fn()} job={{ status: "processando", etapa: "montar", sinalEm: AGORA, agoraIso: AGORA }} />);
    expect(screen.getByText("Editando: gerando os vídeos")).toBeInTheDocument();
  });
  it("precisa de ajuda", () => {
    render(<Mandado sessao={sessao} podeEditar aoAdicionar={vi.fn()} job={{ status: "precisa_ajuda", etapa: null, sinalEm: null, agoraIso: AGORA }} />);
    expect(screen.getByText("Precisa de ajuda: o Victor foi avisado.")).toBeInTheDocument();
  });
});
