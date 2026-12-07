import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Acervo as AcervoDados, BrutoA, JobA, SessaoA, VideoA } from "@/lib/acervo/tipos";
import { Acervo, type Inicial } from "./Acervo";

const cliente = vi.hoisted(() => ({ postar: vi.fn(async (ids: string[]) => ({ mudaram: ids.length })) }));
vi.mock("@/lib/revisao/cliente", () => cliente);
const salvarMock = vi.hoisted(() => ({ salvarNoIphone: vi.fn(async () => "compartilhado") }));
vi.mock("@/lib/revisao/salvar", () => salvarMock);
const nav = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => "/app/acervo" }));

export const sessao = (o: Partial<SessaoA> = {}): SessaoA => ({ id: "s1", tipo: "normal", status: "validado", produto: "Kit 3 t-shirts", criadaEm: "2026-12-03T15:00:00Z", teste: false, naLixeira: false, detalhe: "Montagem: aleatório", ...o });
export const bruto = (o: Partial<BrutoA> = {}): BrutoA => ({ id: "b1", sessaoId: "s1", nome: "clea_store.MOV", tamanho: 403 * 1024 * 1024, duracaoS: 480, status: "enviado", criadoEm: "2026-12-03T15:00:00Z", apagado: false, take: false, ...o });
export const job = (o: Partial<JobA> = {}): JobA => ({ id: "j1", sessaoId: "s1", status: "pronto", etapa: null, progresso: null, iniciadoEm: null, proximaEm: null, criadoEm: "2026-12-03T16:27:00Z", terminadoEm: "2026-12-03T16:50:00Z", motivo: null, log: [], barrados: [], nivel: "pro", custoIaUsd: 0, ...o });
export const video = (o: Partial<VideoA> = {}): VideoA => ({ id: "v1", sessaoId: "s1", jobId: "j1", n: 1, nome: null, status: "aprovado", motivo: null, postadoEm: null, headline: "Headline 1", legenda: "Vem ver", hashtags: "#kit", temArquivo: true, temCapa: false, criadoEm: "2026-12-03T16:50:00Z", ...o });
export const dados = (o: Partial<AcervoDados> = {}): AcervoDados => ({ sessoes: [sessao()], brutos: [bruto()], jobs: [job()], videos: [video(), video({ id: "v2", n: 2, status: "reprovado" })], ...o });
const inicial = (o: Partial<Inicial> = {}): Inicial => ({ parte: "painel", busca: "", filtro: "", sessao: null, periodo: { tipo: "mes", ref: "2026-12-03" }, ...o });

const resp = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
const fetchMock = vi.fn<(u: string, i?: RequestInit) => Promise<Response>>(async () => resp(200, { jobId: "j9" }));
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});
const brutos = (o: Partial<Inicial> = {}) => inicial({ parte: "brutos", ...o });
const abrir = (acervo: AcervoDados, papel: "dona" | "mentora" | "operador" = "dona", o: Partial<Inicial> = {}) =>
  render(<Acervo acervo={acervo} papel={papel} hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={brutos(o)} />);
const linha = (produto: string) => screen.getByRole("listitem", { name: produto });

describe("Painel (07h)", () => {
  it("mostra os números do mês com rótulo", () => {
    render(<Acervo acervo={dados()} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial()} />);
    const painel = screen.getByRole("region", { name: "Painel" });
    expect(within(painel).getByText("Dezembro de 2026")).toBeInTheDocument();
    expect(within(painel).queryByText(/0 min/)).not.toBeInTheDocument();
    const rotulos = [...painel.querySelectorAll(".cs-stat-label")].map((x) => x.textContent);
    expect(rotulos).toEqual(["Brutos enviados", "Vídeos editados", "Postados", "Faltam postar", "Produtos", "Aprovação"]);
    expect(within(painel).getByText("50%")).toBeInTheDocument();
  });
  it("aprovação diz a base", () => {
    render(<Acervo acervo={dados()} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial()} />);
    const painel = screen.getByRole("region", { name: "Painel" });
    expect(within(painel).getByText("dos revisados")).toHaveClass("acv-base");
  });
  it("período: Escolher datas", () => {
    render(<Acervo acervo={dados()} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial()} />);
    expect(screen.getByRole("button", { name: "Escolher datas" })).toBeInTheDocument();
    expect(screen.queryByText("De–Até")).not.toBeInTheDocument();
  });
  it("◀ volta um mês", async () => {
    const u = userEvent.setup();
    render(<Acervo acervo={dados()} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial()} />);
    await u.click(screen.getByRole("button", { name: "Período anterior" }));
    expect(screen.getByText("Novembro de 2026")).toBeInTheDocument();
  });
  it("acervo vazio → Nada neste período", () => {
    render(<Acervo acervo={{ sessoes: [], brutos: [], jobs: [], videos: [] }} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial()} />);
    expect(screen.getAllByText("Nada neste período").length).toBeGreaterThan(0);
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByText(/0 min/)).not.toBeInTheDocument();
  });
  it("busca filtra pelo produto e as partes trocam", async () => {
    const u = userEvent.setup();
    render(<Acervo acervo={dados()} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial()} />);
    await u.type(screen.getByRole("searchbox", { name: "Buscar produto" }), "blusa");
    expect(within(screen.getByRole("region", { name: "Painel" })).getAllByText("0").length).toBeGreaterThan(0);
    await u.click(screen.getByRole("button", { name: "Brutos" }));
    expect(screen.queryByRole("region", { name: "Painel" })).not.toBeInTheDocument();
  });
});

describe("Brutos (07h)", () => {
  it("mostra arquivos, takes agrupados e o estado Editado com a edição", () => {
    const a = dados({
      brutos: [bruto(), ...[1, 2, 3].map((i) => bruto({ id: `t${i}`, nome: `take-${i}.mp4`, take: true }))],
      jobs: [job({ id: "j0", criadoEm: "2026-12-02T10:00:00Z" }), job()],
      videos: [video({ id: "v0", jobId: "j0" }), video(), video({ id: "v2", n: 2 })],
    });
    abrir(a);
    const l = linha("Kit 3 t-shirts");
    expect(within(l).getByText("clea_store.MOV · 403 MB")).toBeInTheDocument();
    expect(within(l).getByText("3 takes")).toBeInTheDocument();
    expect(within(l).getByText("Editado")).toBeInTheDocument();
    expect(within(l).getByText("2 vídeos · Edição 2")).toBeInTheDocument();
    expect(within(l).getByRole("link", { name: "Ver resultado" })).toHaveAttribute("href", "/app/acervo?parte=editados&sessao=s1");
  });
  it("PRO MAX aparece no andamento e no nível da edição (08c)", () => {
    abrir(dados({ sessoes: [sessao({ status: "gravado" })], videos: [], jobs: [job({ status: "processando", progresso: { pct: 35 }, terminadoEm: null, nivel: "pro_max" })] }));
    expect(within(linha("Kit 3 t-shirts")).getByText("Em edição · PRO MAX · 35%")).toBeInTheDocument();
  });
  it("custo de IA da edição nos detalhes técnicos (08c)", () => {
    abrir(dados({ jobs: [job({ custoIaUsd: 3.42 })] }), "operador");
    expect(screen.getByText("Custo de IA: US$ 3,42")).toBeInTheDocument();
  });
  it("em edição mostra o andamento e o link para a sessão", () => {
    abrir(dados({ sessoes: [sessao({ status: "gravado" })], videos: [], jobs: [job({ status: "processando", progresso: { pct: 45 }, terminadoEm: null })] }));
    const l = linha("Kit 3 t-shirts");
    expect(within(l).getByText("Em edição · 45%")).toBeInTheDocument();
    expect(within(l).getByRole("link", { name: "Ver andamento" })).toHaveAttribute("href", "/app/sessao/s1");
  });
  it("pronto para editar manda para edição", async () => {
    const u = userEvent.setup();
    abrir(dados({ sessoes: [sessao({ status: "bruto" })], jobs: [], videos: [] }));
    await u.click(within(linha("Kit 3 t-shirts")).getByRole("button", { name: "Mandar para edição" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/sessao/mandar", expect.objectContaining({ body: JSON.stringify({ id: "s1" }) }));
    expect(nav.refresh).toHaveBeenCalled();
  });
  it("editar de novo: confirma, pede o motivo e manda", async () => {
    const u = userEvent.setup();
    abrir(dados());
    await u.click(within(linha("Kit 3 t-shirts")).getByRole("button", { name: "Editar de novo" }));
    expect(screen.getByText("Esse vídeo já foi editado. Tem certeza que deseja multiplicar de novo?")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Sim" }));
    const campo = screen.getByLabelText("Conte-nos o motivo, para que possamos melhorar a sua experiência");
    await u.type(campo, "ok");
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
    await u.type(campo, " cortes ruins");
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/sessao/reeditar", expect.objectContaining({ body: JSON.stringify({ id: "s1", motivo: "ok cortes ruins", nivel: "pro" }) }));
    expect(nav.push).toHaveBeenCalledWith("/app/sessao/s1");
  });
  it("editar de novo: escolhe o nível, começando no da edição anterior (08c)", async () => {
    const u = userEvent.setup();
    abrir(dados());
    await u.click(within(linha("Kit 3 t-shirts")).getByRole("button", { name: "Editar de novo" }));
    await u.click(screen.getByRole("button", { name: "Sim" }));
    const grupo = screen.getByRole("radiogroup", { name: "Nível da edição" });
    expect(within(grupo).getByRole("radio", { name: "Edição PRO" })).toBeChecked();
    await u.click(within(grupo).getByRole("radio", { name: "Edição PRO MAX" }));
    await u.type(screen.getByLabelText("Conte-nos o motivo, para que possamos melhorar a sua experiência"), "cortes ruins");
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/sessao/reeditar", expect.objectContaining({ body: JSON.stringify({ id: "s1", motivo: "cortes ruins", nivel: "pro_max" }) }));
  });
  it("editar de novo de um vídeo único não oferece PRO MAX (08c)", async () => {
    const u = userEvent.setup();
    abrir(dados({ sessoes: [sessao({ tipo: "unico" })] }));
    await u.click(within(linha("Kit 3 t-shirts")).getByRole("button", { name: "Editar de novo" }));
    await u.click(screen.getByRole("button", { name: "Sim" }));
    expect(screen.queryByRole("radiogroup", { name: "Nível da edição" })).toBeNull();
    await u.type(screen.getByLabelText("Conte-nos o motivo, para que possamos melhorar a sua experiência"), "cortes ruins");
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/sessao/reeditar", expect.objectContaining({ body: JSON.stringify({ id: "s1", motivo: "cortes ruins", nivel: "pro" }) }));
  });
  it("bruto apagado: explica", async () => {
    fetchMock.mockResolvedValueOnce(resp(409, { erro: "bruto_apagado" }));
    const u = userEvent.setup();
    abrir(dados());
    await u.click(within(linha("Kit 3 t-shirts")).getByRole("button", { name: "Editar de novo" }));
    await u.click(screen.getByRole("button", { name: "Sim" }));
    await u.type(screen.getByLabelText("Conte-nos o motivo, para que possamos melhorar a sua experiência"), "cortes ruins");
    await u.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("O arquivo bruto desta gravação já foi apagado para liberar espaço.")).toBeInTheDocument();
  });
  it("mentora não vê botões; detalhes técnicos só para o operador", () => {
    const a = dados({ jobs: [job({ log: ["publicado · videos 2"], barrados: [{ n: 3, motivo: "palavra cortada" }] })] });
    const { unmount } = abrir(a, "mentora");
    expect(within(linha("Kit 3 t-shirts")).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText("Detalhes técnicos")).not.toBeInTheDocument();
    unmount();
    abrir(a, "dona");
    expect(screen.queryByText("Detalhes técnicos")).not.toBeInTheDocument();
    cleanupAndOperador(a);
  });
  it("filtro Ajuda mostra só quem precisa de ajuda", () => {
    abrir(dados({ sessoes: [sessao(), sessao({ id: "s2", produto: "Blusa", status: "gravado" })], jobs: [job(), job({ id: "j2", sessaoId: "s2", status: "precisa_ajuda" })] }), "dona", { filtro: "ajuda" });
    expect(screen.getByRole("listitem", { name: "Blusa" })).toBeInTheDocument();
    expect(screen.queryByRole("listitem", { name: "Kit 3 t-shirts" })).not.toBeInTheDocument();
  });
});

function cleanupAndOperador(a: AcervoDados) {
  cleanup();
  abrir(a, "operador");
  expect(screen.getByText("Detalhes técnicos")).toBeInTheDocument();
  expect(screen.getByText("Montagem: aleatório")).toBeInTheDocument();
  expect(screen.getByText("Vídeo 3 barrado: palavra cortada")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Baixar clea_store.MOV" })).toHaveAttribute("href", "/api/media/bruto/b1?baixar=1");
}

describe("Editados (07h)", () => {
  const duasEdicoes = () =>
    dados({
      jobs: [job({ id: "j0", criadoEm: "2026-12-02T10:00:00Z", terminadoEm: "2026-12-02T11:00:00Z" }), job()],
      videos: [
        video({ id: "a1", jobId: "j0", n: 1, headline: "Velho 1", status: "aprovado", postadoEm: "2026-12-02T15:00:00Z" }),
        video({ id: "b1", n: 1, headline: "Novo 1", status: "aprovado" }),
        video({ id: "b2", n: 2, headline: "Novo 2", status: "pendente" }),
        video({ id: "b3", n: 3, headline: "Novo 3", status: "reprovado" }),
        video({ id: "b4", n: 4, headline: "Novo 4", status: "aprovado" }),
      ],
    });
  const editados = (acervo: AcervoDados, o: Partial<Inicial> = {}, papel: "dona" | "mentora" = "dona") =>
    render(<Acervo acervo={acervo} papel={papel} hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial({ parte: "editados", ...o })} />);

  it("cada edição é um grupo, com contagem e o link para revisar", () => {
    editados(duasEdicoes());
    const e2 = screen.getByRole("region", { name: "Kit 3 t-shirts, Edição 2" });
    expect(within(e2).getByText("4 vídeos · 2 aprovados · 0 postados")).toBeInTheDocument();
    expect(within(e2).getByRole("link", { name: "Revisar esta edição" })).toHaveAttribute("href", "/app/sessao/s1?edicao=j1");
    expect(screen.getByRole("region", { name: "Kit 3 t-shirts, Edição 1" })).toBeInTheDocument();
  });
  it("edição PRO MAX leva o nível no grupo (08c)", () => {
    const d = duasEdicoes();
    editados({ ...d, jobs: [d.jobs[0], job({ nivel: "pro_max" })] });
    expect(screen.getByRole("region", { name: "Kit 3 t-shirts, Edição 2 · PRO MAX" })).toBeInTheDocument();
    expect(screen.getByText(/Edição 2 · PRO MAX ·/)).toBeInTheDocument();
  });
  it("Não postados mostra só aprovados sem postar", async () => {
    const u = userEvent.setup();
    editados(duasEdicoes());
    await u.click(screen.getByRole("button", { name: "Não postados" }));
    expect(screen.getByText("Novo 1")).toBeInTheDocument();
    expect(screen.getByText("Novo 4")).toBeInTheDocument();
    for (const t of ["Novo 2", "Novo 3", "Velho 1"]) expect(screen.queryByText(t)).not.toBeInTheDocument();
  });
  it("Postei com a data trocada marca o vídeo naquele dia", async () => {
    const u = userEvent.setup();
    editados(duasEdicoes(), { filtro: "nao_postados" });
    const card = screen.getByText("Novo 1").closest("article")!;
    await u.click(within(card).getByRole("button", { name: "Postei" }));
    const quadro = await screen.findByRole("dialog", { name: "Quando você postou?" });
    const data = within(quadro).getByLabelText("Data do post");
    await u.clear(data);
    await u.type(data, "2026-12-01");
    await u.click(within(quadro).getByRole("button", { name: "Marcar como postado" }));
    expect(cliente.postar).toHaveBeenCalledWith(["b1"], "2026-12-01");
    expect(screen.queryByText("Novo 1")).not.toBeInTheDocument();
  });
  it("se salvar falhar, só aquele vídeo volta", async () => {
    const u = userEvent.setup();
    cliente.postar.mockRejectedValueOnce(new Error("rede"));
    editados(duasEdicoes(), { filtro: "nao_postados" });
    await u.click(within(screen.getByText("Novo 1").closest("article")!).getByRole("button", { name: "Postei" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Marcar como postado" }));
    expect(await screen.findByText(/Não consegui salvar/)).toBeInTheDocument();
    expect(screen.getByText("Novo 1")).toBeInTheDocument();
  });
  it("marcar todos da edição", async () => {
    const u = userEvent.setup();
    editados(duasEdicoes(), { filtro: "nao_postados" });
    await u.click(screen.getByRole("button", { name: "Marcar todos como postados" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Marcar como postado" }));
    expect(cliente.postar).toHaveBeenCalledWith(["b1", "b4"], "2026-12-03");
  });
  it("desmarcar volta para não postado", async () => {
    const u = userEvent.setup();
    editados(duasEdicoes(), { filtro: "postados" });
    await u.click(screen.getByRole("button", { name: "Postado 02/12 ✎" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Desmarcar" }));
    expect(cliente.postar).toHaveBeenCalledWith(["a1"], null);
  });
  it("acervo: Baixar e Descartar — Postei só em aprovado; mentora vê sem botões e pode baixar", async () => {
    const u = userEvent.setup();
    editados(duasEdicoes(), {}, "mentora");
    expect(screen.queryByRole("button", { name: "Postei" })).not.toBeInTheDocument();
    expect(screen.getByText("Postado 02/12")).toBeInTheDocument();
    await u.click(within(screen.getByText("Novo 1").closest("article")!).getByRole("button", { name: "Baixar" }));
    expect(salvarMock.salvarNoIphone).toHaveBeenCalledWith({ id: "b1", nome: "video-1" }, "video");
  });
  it("reprovado e pendente não têm Postei; selo de revisão aparece", () => {
    editados(duasEdicoes());
    const c2 = screen.getByText("Novo 2").closest("article")!;
    expect(within(c2).getByText("Para revisar")).toBeInTheDocument();
    expect(within(c2).queryByRole("button", { name: "Postei" })).not.toBeInTheDocument();
    expect(within(screen.getByText("Novo 3").closest("article")!).getByText("Reprovado")).toBeInTheDocument();
  });
  it("tocar no vídeo abre os textos para copiar", async () => {
    const u = userEvent.setup();
    editados(duasEdicoes());
    await u.click(screen.getByRole("button", { name: "Novo 1" }));
    const quadro = await screen.findByRole("dialog", { name: "Vídeo 1 · Kit 3 t-shirts" });
    expect(within(quadro).getByRole("button", { name: "Copiar legenda + hashtags" })).toBeInTheDocument();
  });
  it("Ver resultado de uma gravação filtra por ela; sem nada → vazio", () => {
    const { unmount } = editados(dados({ sessoes: [sessao(), sessao({ id: "s2", produto: "Blusa" })], videos: [video(), video({ id: "x", sessaoId: "s2", headline: "Da blusa" })] }), { sessao: "s2" });
    expect(screen.getByText("Da blusa")).toBeInTheDocument();
    expect(screen.queryByText("Headline 1")).not.toBeInTheDocument();
    unmount();
    editados(dados({ videos: [] }));
    expect(screen.getByText("Nenhum vídeo aqui")).toBeInTheDocument();
  });
});

describe("painel clicável (22)", () => {
  const painelDe = () => render(<Acervo acervo={dados({ videos: [video({ postadoEm: "2026-12-02T12:00:00-03:00" }), video({ id: "v2", n: 2, postadoEm: "2026-11-02T12:00:00-03:00" })] })} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial()} />);
  it("cards do painel levam à lista certa no mesmo período", async () => {
    const u = userEvent.setup();
    const troca = vi.spyOn(window.history, "replaceState");
    painelDe();
    await u.click(screen.getByRole("button", { name: "Ver Postados" }));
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
  it("faltam postar abre os não postados sem recorte", async () => {
    const u = userEvent.setup();
    const troca = vi.spyOn(window.history, "replaceState");
    painelDe();
    await u.click(screen.getByRole("button", { name: "Ver Faltam postar" }));
    const url = String(troca.mock.calls.at(-1)?.[2]);
    expect(url).toContain("filtro=nao_postados");
    expect(url).not.toContain("recorte");
  });
  it("nome do produto no grupo abre o produto", () => {
    render(<Acervo acervo={dados({ sessoes: [sessao({ produtoId: "p1" })] })} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial({ parte: "editados" })} />);
    expect(screen.getAllByRole("link", { name: "Kit 3 t-shirts" })[0]).toHaveAttribute("href", "/app/produtos/p1");
  });
});

describe("filtros (17)", () => {
  it("filtros numa fileira", () => {
    render(<Acervo acervo={dados()} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={{ ...inicial(), parte: "editados" }} />);
    expect(screen.getByRole("group", { name: "Parte do acervo" }).closest("[data-rolavel]")).not.toBeNull();
    expect(screen.getByRole("group", { name: "Mostrar" }).closest("[data-rolavel]")).not.toBeNull();
  });
});

describe("revisão final (07h)", () => {
  it("sem bruto no app (migrado ou apagado), não oferece Editar de novo", () => {
    abrir(dados({ brutos: [] }));
    expect(within(linha("Kit 3 t-shirts")).queryByRole("button", { name: "Editar de novo" })).not.toBeInTheDocument();
    cleanup();
    abrir(dados({ brutos: [bruto({ apagado: true })] }));
    expect(within(linha("Kit 3 t-shirts")).queryByRole("button", { name: "Editar de novo" })).not.toBeInTheDocument();
  });
  it("Editados: limpar a busca traz de volta os outros produtos", async () => {
    const u = userEvent.setup();
    const a = dados({ sessoes: [sessao(), sessao({ id: "s2", produto: "Blusa" })], videos: [video(), video({ id: "x", sessaoId: "s2", headline: "Da blusa" })] });
    render(<Acervo acervo={a} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial({ parte: "editados", busca: "blusa" })} />);
    expect(screen.queryByText("Headline 1")).not.toBeInTheDocument();
    await u.clear(screen.getByRole("searchbox", { name: "Buscar produto" }));
    expect(screen.getByText("Headline 1")).toBeInTheDocument();
  });
});

describe("ferramentas do operador (08b)", () => {
  const comBarrado = () =>
    dados({
      jobs: [job({ status: "precisa_ajuda" })],
      videos: [video({ id: "p1", n: 1, headline: "Bom 1", status: "pendente" }), video({ id: "b3", n: 3, headline: "Barrado 3", status: "barrado", motivo: "palavra cortada" })],
    });
  it("operador vê o barrado com o motivo e libera: ele vai para Para revisar", async () => {
    const u = userEvent.setup();
    abrir(comBarrado(), "operador");
    const l = linha("Kit 3 t-shirts");
    await u.click(within(l).getByText("Detalhes técnicos"));
    expect(within(l).getByText("Vídeo 3 · palavra cortada")).toBeInTheDocument();
    await u.click(within(l).getByRole("button", { name: "Liberar o vídeo 3" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/operador/liberar", expect.objectContaining({ body: JSON.stringify({ videoId: "b3" }) }));
    expect(within(l).queryByText("Vídeo 3 · palavra cortada")).not.toBeInTheDocument();
    await u.click(screen.getAllByRole("button", { name: "Editados" })[0]);
    expect(screen.getByText("Barrado 3")).toBeInTheDocument();
  });
  it("dona não vê barrado em lugar nenhum", async () => {
    const u = userEvent.setup();
    abrir(comBarrado(), "dona");
    expect(screen.queryByText(/palavra cortada/)).not.toBeInTheDocument();
    await u.click(screen.getAllByRole("button", { name: "Editados" })[0]);
    expect(screen.queryByText("Barrado 3")).not.toBeInTheDocument();
    expect(screen.getByText("Bom 1")).toBeInTheDocument();
  });
  it("Tentar de novo só sem vídeo dela (erro, ou ajuda só com barrados)", async () => {
    const u = userEvent.setup();
    abrir(comBarrado(), "operador");
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).not.toBeInTheDocument();
    cleanup();
    abrir(dados({ jobs: [job({ status: "precisa_ajuda" })], videos: [video({ id: "b3", n: 3, status: "barrado", motivo: "x" })] }), "operador");
    await u.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/operador/tentar", expect.objectContaining({ body: JSON.stringify({ jobId: "j1" }) }));
    expect(nav.refresh).toHaveBeenCalled();
  });
  it("Descartar nos Editados só para o operador", async () => {
    const u = userEvent.setup();
    render(<Acervo acervo={dados()} papel="dona" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial({ parte: "editados" })} />);
    expect(screen.queryByRole("button", { name: /Descartar/ })).not.toBeInTheDocument();
    cleanup();
    render(<Acervo acervo={dados()} papel="operador" hoje="2026-12-03" sinalEm={null} agoraIso="2026-12-03T17:00:00Z" inicial={inicial({ parte: "editados" })} />);
    expect(screen.getAllByText("Headline 1")).toHaveLength(2); // v1 e v2 têm a mesma headline no fixture
    await u.click(screen.getByRole("button", { name: "Descartar o vídeo 1" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Descartar" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/operador/descartar", expect.objectContaining({ body: JSON.stringify({ videoId: "v1" }) }));
    expect(screen.getAllByText("Headline 1")).toHaveLength(1);
  });
});
