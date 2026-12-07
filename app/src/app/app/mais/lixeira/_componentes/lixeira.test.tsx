// 20: Mais › Lixeira — o que foi excluído nos últimos 30 dias, com Restaurar.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => "/app/mais/lixeira" }));
import { secaoAtiva } from "../../../_componentes/Casca";
import { Lixeira } from "./Lixeira";

const fetchMock = vi.fn<(u: string, i?: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});
const AGORA = "2026-12-06T12:00:00Z";
const itens = [
  { tipo: "produto" as const, id: "p1", nome: "Regata", excluidoEm: "2026-12-03T12:00:00Z" },
  { tipo: "sessao" as const, id: "s1", nome: "Blusa", excluidoEm: "2026-12-06T10:00:00Z" },
];

describe("Lixeira (20)", () => {
  it("lista com há quantos dias, quanto falta e Restaurar", () => {
    render(<Lixeira itens={itens} agoraIso={AGORA} podeEditar />);
    expect(screen.getByText("Regata")).toBeInTheDocument();
    expect(screen.getByText("Produto · excluído há 3 dias · some em 27 dias")).toBeInTheDocument();
    expect(screen.getByText("Gravação · excluída hoje · some em 30 dias")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Restaurar/ })).toHaveLength(2);
  });
  it("restaurar chama o servidor e tira da lista", async () => {
    const u = userEvent.setup();
    render(<Lixeira itens={itens} agoraIso={AGORA} podeEditar />);
    await u.click(screen.getByRole("button", { name: "Restaurar Regata" }));
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ acao: "restaurar", tipo: "produto", id: "p1" });
    expect(screen.queryByText("Regata")).not.toBeInTheDocument();
    expect(nav.refresh).toHaveBeenCalled();
  });
  it("gravação de produto que está na lixeira: avisa para restaurar o produto", async () => {
    const u = userEvent.setup();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ erro: "produto_na_lixeira" }), { status: 409 }));
    render(<Lixeira itens={itens} agoraIso={AGORA} podeEditar />);
    await u.click(screen.getByRole("button", { name: "Restaurar Blusa" }));
    expect(await screen.findByText("Restaure o produto primeiro.")).toBeInTheDocument();
    expect(screen.getByText("Blusa")).toBeInTheDocument();
  });
  it("vazia: Nada na lixeira.; mentora só vê", () => {
    const { unmount } = render(<Lixeira itens={[]} agoraIso={AGORA} podeEditar />);
    expect(screen.getByText("Nada na lixeira.")).toBeInTheDocument();
    unmount();
    render(<Lixeira itens={itens} agoraIso={AGORA} podeEditar={false} />);
    expect(screen.queryByRole("button", { name: /^Restaurar/ })).toBeNull();
  });
  it("aba Mais ativa em /app/mais/lixeira", () => {
    expect(secaoAtiva("/app/mais/lixeira")).toBe("mais");
  });
});
