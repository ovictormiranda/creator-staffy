import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/app" }));
import { HojeCliente } from "./HojeCliente";

const base = { hoje: "2026-12-03", agoraIso: "2026-12-03T15:00:00Z", itensHoje: [], semana: [], produtos: [], capasPorProduto: {}, podeEditar: true };

const zeros = { faltaEnviar: 0, emEdicao: 0, paraRevisar: 0, faltaPostar: 0 };

describe("contadores do Estúdio (07h)", () => {
  it("os 4 aparecem sempre, com 0, e levam ao Acervo filtrado", () => {
    render(<HojeCliente {...base} contadores={zeros} />);
    expect(screen.getByRole("link", { name: /Falta enviar/ })).toHaveAttribute("href", "/app/acervo?parte=brutos&filtro=enviar");
    expect(screen.getByRole("link", { name: /Em edição/ })).toHaveAttribute("href", "/app/acervo?parte=brutos&filtro=edicao");
    expect(screen.getByRole("link", { name: /Para revisar/ })).toHaveAttribute("href", "/app/acervo?parte=editados&filtro=revisar");
    expect(screen.getByRole("link", { name: /Falta postar/ })).toHaveAttribute("href", "/app/acervo?parte=editados&filtro=nao_postados");
    expect(screen.getAllByText("0")).toHaveLength(4);
  });
  it("mostra os números e o aviso de espaço", () => {
    render(<HojeCliente {...base} contadores={{ faltaEnviar: 1, emEdicao: 2, paraRevisar: 22, faltaPostar: 5 }} espacoCheio />);
    expect(screen.getByText("22")).toBeInTheDocument();
    expect(screen.getByText(/Seu espaço está quase cheio/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Liberar espaço" })).toHaveAttribute("href", "/app/espaco");
  });
});

describe("topo do Estúdio (09, 17)", () => {
  it("sem botão Produtos no topo (a aba já leva); + Compromisso e avulso continuam", () => {
    render(<HojeCliente {...base} contadores={zeros} />);
    expect(screen.queryByRole("link", { name: "Produtos" })).toBeNull();
    expect(screen.getByRole("button", { name: /Compromisso/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Enviar vídeo avulso" })).toBeInTheDocument();
  });
});

describe("Estúdio (17)", () => {
  const semana = [
    { dia: "2026-11-30", programadas: 2, feitas: 0 },
    { dia: "2026-12-01", programadas: 0, feitas: 0 },
  ];
  it("semana com legenda gravadas / planejadas e dia vazio sem ponto", () => {
    render(<HojeCliente {...base} semana={semana} contadores={zeros} />);
    expect(screen.getByText("gravadas / planejadas")).toBeInTheDocument();
    expect(screen.queryByText("·")).toBeNull();
  });
  it("folha do produto: 1 sessão no singular", async () => {
    const produtos = [{ id: "p", nome: "Regata", fotoVideoId: null, sessoes: 1, videos: 0, aprovados: 0, postados: 0 }];
    render(<HojeCliente {...base} produtos={produtos} contadores={zeros} />);
    await userEvent.click(screen.getByRole("button", { name: /Regata/ }));
    expect(screen.getByText("1 sessão")).toBeInTheDocument();
  });
  it("capa que não carrega vira sem vídeo ainda", () => {
    const produtos = [{ id: "p", nome: "Regata", fotoVideoId: "v1", sessoes: 1, videos: 3, aprovados: 0, postados: 0 }];
    const { container } = render(<HojeCliente {...base} produtos={produtos} contadores={zeros} />);
    fireEvent.error(container.querySelector(".hoje-produto img")!);
    expect(screen.getByText("sem vídeo ainda")).toBeInTheDocument();
  });
});
