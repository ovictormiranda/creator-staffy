import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BrutosParaEditar } from "./BrutosParaEditar";
import { TestesDosAparelhos } from "./TestesDosAparelhos";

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

describe("TestesDosAparelhos", () => {
  const R = {
    versao: 1 as const,
    camera: { estado: "ok" as const, largura: 1920, altura: 1080, qps: 60 },
    gravacao: { estado: "ok" as const, formato: "video/mp4", mbps: 12, bytes: 15e6, duracaoS: 10, largura: 1080, altura: 1920 },
    janela: { estado: "ok" as const, abriu: true, abertaAoVoltar: false, foraS: 25, botoes: ["seekforward"], resposta: "sumiu" as const, numero: "parou" as const },
    ambiente: { ua: "ua", standalone: true, telaL: 390, telaA: 844, livreMB: 2000, wakeLock: true },
  };
  const testes = [
    { pessoa: "Vanessa", aparelho: "iPhone · iOS 18.2 · app instalado", aparelhoId: "a1", criadoEm: "2026-12-02T21:05:00Z", selos: ["câmera 1080p60", "grava MP4", "janela sumiu"], resultado: R },
  ];
  it("lista pessoa, aparelho, data e selos; tocar mostra o detalhe", async () => {
    render(<TestesDosAparelhos testes={testes} />);
    expect(screen.getByText("Vanessa")).toBeInTheDocument();
    expect(screen.getByText(/iPhone · iOS 18.2 · app instalado/)).toBeInTheDocument();
    expect(screen.getByText(/02\/12/)).toBeInTheDocument();
    expect(screen.getByText("janela sumiu")).toBeInTheDocument();
    await userEvent.click(screen.getByText("Ver detalhe"));
    expect(screen.getByText(/1920×1080 a 60 qps/)).toBeInTheDocument();
    expect(screen.getByText(/12 Mb\/s/)).toBeInTheDocument();
    expect(screen.getByText(/fora 25 s/)).toBeInTheDocument();
    expect(screen.getByText(/aberta ao voltar: não/)).toBeInTheDocument();
    expect(screen.getByText(/seekforward/)).toBeInTheDocument();
  });
  it("detalhe com estados legíveis", async () => {
    const r = { ...R, gravacao: { estado: "nao_suportado" as const } };
    render(<TestesDosAparelhos testes={[{ ...testes[0], resultado: r }]} />);
    await userEvent.click(screen.getByText("Ver detalhe"));
    expect(screen.getByText(/Gravação: não suportado/)).toBeInTheDocument();
  });
  it("sem testes mostra o vazio", () => {
    render(<TestesDosAparelhos testes={[]} />);
    expect(screen.getByText("Ninguém testou o aparelho ainda.")).toBeInTheDocument();
  });
});
