import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { curadoriaExemplo, roteiroExemplo } from "@/lib/preparacao/__dourado__/fixtures";
import { novaSessao, novaSessaoUnica } from "@/lib/preparacao/sessao";
import type { Sessao } from "@/lib/preparacao/tipos";
import { Preparacao } from "./Preparacao";

const S = "44444444-4444-4444-8444-444444444444";
const ctx = { roteiro: roteiroExemplo(), curadoria: curadoriaExemplo() };
const agora = Date.now();
const sessao = (extra: Partial<Sessao> = {}): Sessao =>
  ({ ...novaSessao(roteiroExemplo(), agora - 600_000), id: S, tipo: "normal", produto_id: "p", cen: 2, modo: "mesmo", status: "pronto", prep_fim: agora - 300_000, ...extra }) as Sessao;
const montar = (s: Sessao, podeEditar = true) => render(<Preparacao inicial={{ sessao: s, updatedAt: "v0" }} ctx={ctx} produto={{ nome: "Blusa", fotoUrl: null, curadoria: false }} podeEditar={podeEditar} />);
const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ updated_at: "v1" }), { status: 200 }));
const salvamentos = () => fetchMock.mock.calls.filter((c) => String(c[0]) === "/api/sessao/salvar").map((c) => JSON.parse((c[1] as RequestInit).body as string));

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

describe("como gravar", () => {
  it("pronto mostra a escolha; escolher leva ao roteiro gravando", async () => {
    montar(sessao());
    expect(screen.getByRole("heading", { name: /Preparação concluída em 5:00/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Como você vai gravar?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Vendo o roteiro em outra tela/ }));
    expect(screen.getByText(/Gravando \d+:\d\d/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Terminei de gravar" })).toBeInTheDocument();
  });
});

describe("roteiro para consultar", () => {
  const gravando = () => sessao({ status: "gravando", rec_ini: agora - 60_000 });

  it("mostra os cenários com as palavras-chave; tocar no take marca e salva", async () => {
    montar(gravando());
    expect(screen.getByText("Ao chegar aqui, diga “CENÁRIO 1”.")).toBeInTheDocument();
    expect(screen.getAllByText("Diga “GANCHO” antes de cada um").length).toBe(2);
    const g2 = screen.getByRole("button", { name: /^G2 / });
    expect(g2).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(g2);
    expect(g2).toHaveAttribute("aria-pressed", "true");
    // G2 é o segundo gancho: chave "g1" no plano (como no protótipo)
    await vi.waitFor(() => expect(salvamentos().some((b) => b.roteiro.feitos?.g1 === true)).toBe(true), { timeout: 3000 });
  });

  it("A+ aumenta a letra", async () => {
    montar(gravando());
    const lista = screen.getByTestId("roteiro-gravacao");
    const antes = Number(lista.style.getPropertyValue("--escala"));
    await userEvent.click(screen.getByRole("button", { name: "Aumentar a letra" }));
    expect(Number(lista.style.getPropertyValue("--escala"))).toBeCloseTo(antes + 0.15);
  });

  it("Terminei de gravar leva ao envio do bruto", async () => {
    montar(gravando());
    await userEvent.click(screen.getByRole("button", { name: "Terminei de gravar" }));
    expect(screen.getByRole("heading", { name: "Envie o bruto" })).toBeInTheDocument();
  });

  it("voltar para a preparação pede confirmação e volta", async () => {
    montar(gravando());
    await userEvent.click(screen.getByRole("button", { name: "Voltar para a preparação" }));
    const q = await screen.findByRole("dialog", { name: "Voltar para a preparação?" });
    await userEvent.click(within(q).getByRole("button", { name: "Voltar para a preparação" }));
    expect(screen.getByRole("button", { name: "Começar a gravar" })).toBeInTheDocument();
  });

  it("vídeo único mostra as cenas sem palavras-chave", () => {
    const u = { ...novaSessaoUnica(roteiroExemplo(), curadoriaExemplo(), "tryon", agora - 60_000), id: S, status: "gravando", rec_ini: agora - 1000 } as Sessao;
    montar(u);
    expect(screen.getByText("Cenas, nesta ordem")).toBeInTheDocument();
    expect(screen.queryByText(/GANCHO/)).toBeNull();
    expect(screen.getByRole("button", { name: /^1\. Antes / })).toBeInTheDocument();
  });

  it("mentora vê os takes sem marcar", async () => {
    montar(gravando(), false);
    const g2 = screen.getByRole("button", { name: /^G2 / });
    expect(g2).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Terminei de gravar" })).toBeNull();
  });
});
