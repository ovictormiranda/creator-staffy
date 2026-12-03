import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Acervo as AcervoDados, BrutoA, JobA, SessaoA, VideoA } from "@/lib/acervo/tipos";
import { Acervo, type Inicial } from "./Acervo";

const nav = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => "/app/acervo" }));

export const sessao = (o: Partial<SessaoA> = {}): SessaoA => ({ id: "s1", tipo: "normal", status: "validado", produto: "Kit 3 t-shirts", criadaEm: "2026-12-03T15:00:00Z", teste: false, naLixeira: false, ...o });
export const bruto = (o: Partial<BrutoA> = {}): BrutoA => ({ id: "b1", sessaoId: "s1", nome: "clea_store.MOV", tamanho: 403 * 1024 * 1024, duracaoS: 480, status: "enviado", criadoEm: "2026-12-03T15:00:00Z", apagado: false, take: false, ...o });
export const job = (o: Partial<JobA> = {}): JobA => ({ id: "j1", sessaoId: "s1", status: "pronto", etapa: null, progresso: null, iniciadoEm: null, proximaEm: null, criadoEm: "2026-12-03T16:27:00Z", terminadoEm: "2026-12-03T16:50:00Z", motivo: null, log: [], barrados: [], ...o });
export const video = (o: Partial<VideoA> = {}): VideoA => ({ id: "v1", sessaoId: "s1", jobId: "j1", n: 1, nome: null, status: "aprovado", postadoEm: null, headline: "Headline 1", legenda: "Vem ver", hashtags: "#kit", temArquivo: true, temCapa: false, criadoEm: "2026-12-03T16:50:00Z", ...o });
export const dados = (o: Partial<AcervoDados> = {}): AcervoDados => ({ sessoes: [sessao()], brutos: [bruto()], jobs: [job()], videos: [video(), video({ id: "v2", n: 2, status: "reprovado" })], ...o });
const inicial = (o: Partial<Inicial> = {}): Inicial => ({ parte: "painel", busca: "", filtro: "", sessao: null, periodo: { tipo: "mes", ref: "2026-12-03" }, ...o });

beforeEach(() => vi.clearAllMocks());

describe("Painel (07h)", () => {
  it("mostra os números do mês com rótulo", () => {
    render(<Acervo acervo={dados()} papel="dona" hoje="2026-12-03" inicial={inicial()} />);
    const painel = screen.getByRole("region", { name: "Painel" });
    expect(within(painel).getByText("dezembro de 2026")).toBeInTheDocument();
    const rotulos = [...painel.querySelectorAll(".cs-stat-label")].map((x) => x.textContent);
    expect(rotulos).toEqual(["Brutos enviados", "Vídeos editados", "Postados", "Faltam postar", "Produtos", "Aprovação"]);
    expect(within(painel).getByText("50%")).toBeInTheDocument();
  });
  it("◀ volta um mês", async () => {
    const u = userEvent.setup();
    render(<Acervo acervo={dados()} papel="dona" hoje="2026-12-03" inicial={inicial()} />);
    await u.click(screen.getByRole("button", { name: "Período anterior" }));
    expect(screen.getByText("novembro de 2026")).toBeInTheDocument();
  });
  it("acervo vazio → Nada neste período", () => {
    render(<Acervo acervo={{ sessoes: [], brutos: [], jobs: [], videos: [] }} papel="dona" hoje="2026-12-03" inicial={inicial()} />);
    expect(screen.getAllByText("Nada neste período").length).toBeGreaterThan(0);
    expect(screen.getByText("—")).toBeInTheDocument();
  });
  it("busca filtra pelo produto e as partes trocam", async () => {
    const u = userEvent.setup();
    render(<Acervo acervo={dados()} papel="dona" hoje="2026-12-03" inicial={inicial()} />);
    await u.type(screen.getByRole("searchbox", { name: "Buscar produto" }), "blusa");
    expect(within(screen.getByRole("region", { name: "Painel" })).getAllByText("0").length).toBeGreaterThan(0);
    await u.click(screen.getByRole("button", { name: "Brutos" }));
    expect(screen.queryByRole("region", { name: "Painel" })).not.toBeInTheDocument();
  });
});
