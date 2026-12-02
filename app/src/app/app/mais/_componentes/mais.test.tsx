import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BrutosParaEditar } from "./BrutosParaEditar";

const pedidos = [
  { jobId: "j1", sessaoId: "s1", produto: "Vestido longo azul", criadoEm: "2026-12-02T21:00:00Z", detalhe: "Montagem: mesmo cenário", brutos: [{ id: "b1", nome: "IMG_1.MOV", tamanho: 2 * 1024 ** 3 }] },
  { jobId: "j2", sessaoId: "s2", produto: "Biquíni · avulso", criadoEm: "2026-12-02T22:00:00Z", detalhe: "Pedido: cortes, áudio, textos", brutos: [{ id: "b2", nome: "IMG_2.MOV", tamanho: 300 * 1024 ** 2 }] },
];

describe("BrutosParaEditar", () => {
  it("lista os pedidos com Baixar e Marcar como editado", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    render(<BrutosParaEditar pedidos={pedidos} />);
    expect(screen.getByText("Vestido longo azul")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Baixar IMG_1.MOV/ })).toHaveAttribute("href", "/api/media/bruto/b1?baixar=1");
    expect(screen.getByText(/2,0 GB/)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Marcar como editado" })[0]);
    expect(f).toHaveBeenCalledWith("/api/sessao/editado", expect.objectContaining({ body: JSON.stringify({ jobId: "j1" }) }));
    expect(screen.queryByText("Vestido longo azul")).toBeNull();
    expect(screen.getByText("Biquíni · avulso")).toBeInTheDocument();
  });
  it("sem pedidos mostra o vazio", () => {
    render(<BrutosParaEditar pedidos={[]} />);
    expect(screen.getByText("Nada esperando edição.")).toBeInTheDocument();
  });
});
