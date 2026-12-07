// 22: números do painel levam às listas.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Acervo as AcervoDados, BrutoA, JobA, SessaoA, VideoA } from "@/lib/acervo/tipos";
import { Acervo, type Inicial } from "./Acervo";

const cliente = vi.hoisted(() => ({ postar: vi.fn(async (ids: string[]) => ({ mudaram: ids.length })) }));
vi.mock("@/lib/revisao/cliente", () => cliente);
const salvarMock = vi.hoisted(() => ({ salvarNoIphone: vi.fn(async () => "compartilhado") }));
vi.mock("@/lib/revisao/salvar", () => salvarMock);
const nav = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => "/app/acervo" }));

const sessao = (o: Partial<SessaoA> = {}): SessaoA => ({ id: "s1", tipo: "normal", status: "validado", produto: "Kit 3 t-shirts", criadaEm: "2026-12-03T15:00:00Z", teste: false, naLixeira: false, detalhe: "Montagem: aleatório", ...o });
const bruto = (o: Partial<BrutoA> = {}): BrutoA => ({ id: "b1", sessaoId: "s1", nome: "clea_store.MOV", tamanho: 403 * 1024 * 1024, duracaoS: 480, status: "enviado", criadoEm: "2026-12-03T15:00:00Z", apagado: false, take: false, ...o });
const job = (o: Partial<JobA> = {}): JobA => ({ id: "j1", sessaoId: "s1", status: "pronto", etapa: null, progresso: null, iniciadoEm: null, proximaEm: null, criadoEm: "2026-12-03T16:27:00Z", terminadoEm: "2026-12-03T16:50:00Z", motivo: null, log: [], barrados: [], nivel: "pro", custoIaUsd: 0, ...o });
const video = (o: Partial<VideoA> = {}): VideoA => ({ id: "v1", sessaoId: "s1", jobId: "j1", n: 1, nome: null, status: "aprovado", motivo: null, postadoEm: null, headline: "Headline 1", legenda: "Vem ver", hashtags: "#kit", temArquivo: true, temCapa: false, criadoEm: "2026-12-03T16:50:00Z", ...o });
const dados = (o: Partial<AcervoDados> = {}): AcervoDados => ({ sessoes: [sessao()], brutos: [bruto()], jobs: [job()], videos: [video(), video({ id: "v2", n: 2, status: "reprovado" })], ...o });
const inicial = (o: Partial<Inicial> = {}): Inicial => ({ parte: "painel", busca: "", filtro: "", sessao: null, periodo: { tipo: "mes", ref: "2026-12-03" }, ...o });


describe("painel clicável (22)", () => {
  const painelDe = () => render(<Acervo acervo={dados({ videos: [video({ postadoEm: "2026-12-02T12:00:00-03:00" }), video({ id: "v2", n: 2, postadoEm: "2026-11-02T12:00:00-03:00" })] })} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial()} />);
  it("cards do painel levam à lista certa no mesmo período", async () => {
    const u = userEvent.setup();
    const troca = vi.spyOn(window.history, "replaceState");
    painelDe();
    await u.click(screen.getByRole("button", { name: /^Postados/ }));
    const url = String(troca.mock.calls.at(-1)?.[2]);
    expect(url).toContain("parte=editados");
    expect(url).toContain("filtro=postados");
    expect(url).toContain("recorte=postados");
    expect(url).toContain("p=mes");
    expect(screen.getByText("Dezembro de 2026")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    await u.click(screen.getByRole("button", { name: "Ver tudo" }));
    expect(screen.getAllByRole("article")).toHaveLength(2);
  });
  it("revisão: os números são botões de verdade, com o valor no nome", () => {
    painelDe();
    const b = screen.getByRole("button", { name: /^Postados\s*1$/ });
    expect(b.tagName).toBe("BUTTON");
    expect(b.querySelector("div")).toBeNull();
  });
  it("revisão: trocar o filtro tira o recorte; Ver tudo mantém o período na URL; botão com 44 px", async () => {
    const u = userEvent.setup();
    const troca = vi.spyOn(window.history, "replaceState");
    painelDe();
    await u.click(screen.getByRole("button", { name: /^Postados/ }));
    expect(screen.getByRole("button", { name: "Ver tudo" })).not.toHaveClass("cs-btn-sm");
    await u.click(screen.getByRole("button", { name: "Não postados" }));
    expect(String(troca.mock.calls.at(-1)?.[2])).not.toContain("recorte");
    expect(String(troca.mock.calls.at(-1)?.[2])).toContain("p=mes");
  });
  it("faltam postar abre os não postados sem recorte", async () => {
    const u = userEvent.setup();
    const troca = vi.spyOn(window.history, "replaceState");
    painelDe();
    await u.click(screen.getByRole("button", { name: /^Faltam postar/ }));
    const url = String(troca.mock.calls.at(-1)?.[2]);
    expect(url).toContain("filtro=nao_postados");
    expect(url).not.toContain("recorte");
  });
  it("nome do produto no grupo abre o produto", () => {
    render(<Acervo acervo={dados({ sessoes: [sessao({ produtoId: "p1" })] })} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial({ parte: "editados" })} />);
    expect(screen.getAllByRole("link", { name: "Kit 3 t-shirts" })[0]).toHaveAttribute("href", "/app/produtos/p1");
  });
});

