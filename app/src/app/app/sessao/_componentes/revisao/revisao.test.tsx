import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoDaSessao } from "@/lib/revisao/consultas";
import type { Sessao } from "@/lib/preparacao/tipos";
import { Revisao } from "./Revisao";
import { SeletorEdicao } from "./SeletorEdicao";

const cliente = vi.hoisted(() => ({
  salvarRevisao: vi.fn(async () => ({ ok: true })),
  salvarTextos: vi.fn(async () => ({ ok: true })),
  iniciarRevisao: vi.fn(async () => ({ ok: true })),
  concluirRevisao: vi.fn(async () => ({ ok: true })),
  pausarRevisao: vi.fn(async () => ({ ok: true })),
  pedirIA: vi.fn(async () => "Gira e balança 💃"),
  postar: vi.fn(),
}));
vi.mock("@/lib/revisao/cliente", () => cliente);
vi.mock("@/lib/revisao/salvar", () => ({ salvarNoIphone: vi.fn(async () => "compartilhado") }));

const slot = (...hist: string[]) => ({ hist, i: 0 });
const video = (n: number, extra: Partial<VideoDaSessao> = {}): VideoDaSessao => ({
  id: `v${n}`,
  n,
  nome: `saia-${n}`,
  status: "pendente",
  motivo: null,
  fala: "olha o balanço",
  duracaoS: 21,
  temArquivo: true,
  temCapa: false,
  textos: { headline: { hist: ["Saia linda"], i: 0, alts: ["Gira demais"] }, legenda: slot("Vem ver"), hashtags: slot("#saia #midi") },
  ...extra,
});
const sessao = (status: string, extra = {}) => ({ id: "s1", status, val_ini: Date.now() - 5000, ...extra }) as unknown as Sessao;
const montar = (status = "validando", videos = [video(1), video(2), video(3)], podeEditar = true) => {
  const aoMudarEtapa = vi.fn();
  render(<Revisao sessao={sessao(status)} videos={videos} podeEditar={podeEditar} aoMudarEtapa={aoMudarEtapa} />);
  return aoMudarEtapa;
};

beforeEach(() => {
  vi.clearAllMocks();
  cliente.salvarRevisao.mockImplementation(async () => ({ ok: true }));
  cliente.salvarTextos.mockImplementation(async () => ({ ok: true }));
});

describe("Revisao", () => {
  it("gravado com vídeos: Iniciar revisão chama o servidor e recarrega", async () => {
    const u = userEvent.setup();
    const recarregar = montar("gravado");
    expect(screen.getByText(/3 vídeos prontos/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Iniciar revisão" }));
    expect(cliente.iniciarRevisao).toHaveBeenCalledWith("s1");
    expect(recarregar).toHaveBeenCalled();
  });

  it("27: vídeo sem história mostra o aviso; com história, nada", () => {
    montar("validando", [video(1, { historia: "o gancho promete cores e nenhum módulo do vídeo mostra isso" }), video(2)]);
    expect(screen.getByText("História: o gancho promete cores e nenhum módulo do vídeo mostra isso")).toBeInTheDocument();
  });

  it("27: sem aviso de história, a linha não aparece", () => {
    montar("validando", [video(1)]);
    expect(screen.queryByText(/^História:/)).toBeNull();
  });

  it("aprovar salva e pula para o próximo pendente", async () => {
    const u = userEvent.setup();
    montar("validando", [video(1), video(2, { status: "aprovado" }), video(3)]);
    expect(screen.getByText("Vídeo 1 de 3")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Aprovar" }));
    expect(cliente.salvarRevisao).toHaveBeenCalledWith("v1", "aprovado", expect.any(Number), undefined);
    expect(screen.getByText("Vídeo 3 de 3")).toBeInTheDocument();
  });

  it("reprovar sem motivo não salva; com motivo salva", async () => {
    const u = userEvent.setup();
    montar();
    await u.click(screen.getByRole("button", { name: "Reprovar" }));
    await u.click(screen.getByRole("button", { name: "Confirmar reprovação" }));
    expect(cliente.salvarRevisao).not.toHaveBeenCalled();
    expect(screen.getByText(/Escreve o motivo/)).toBeInTheDocument();
    await u.type(screen.getByLabelText("Motivo da reprovação"), "corte comeu uma palavra");
    await u.click(screen.getByRole("button", { name: "Confirmar reprovação" }));
    expect(cliente.salvarRevisao).toHaveBeenCalledWith("v1", "reprovado", expect.any(Number), "corte comeu uma palavra");
  });

  it("trocar, anterior e editar salvam só aquele campo, com o evento", async () => {
    const u = userEvent.setup();
    montar();
    const headline = screen.getByRole("group", { name: "Headline" });
    await u.click(within(headline).getByRole("button", { name: "Outra versão" }));
    expect(within(headline).getByText("Gira demais")).toBeInTheDocument();
    expect(within(headline).getByText("versão 2/2")).toBeInTheDocument();
    expect(cliente.salvarTextos).toHaveBeenLastCalledWith("v1", "headline", { hist: ["Saia linda", "Gira demais"], i: 1, alts: ["Gira demais"] }, { acao: "trocar", antes: "Saia linda", depois: "Gira demais" });
    await u.click(within(headline).getByRole("button", { name: "Anterior" }));
    expect(cliente.salvarTextos).toHaveBeenLastCalledWith("v1", "headline", { hist: ["Saia linda", "Gira demais"], i: 0, alts: ["Gira demais"] }, undefined);
    await u.click(within(headline).getByRole("button", { name: "Editar" }));
    const campo = within(headline).getByRole("textbox");
    await u.clear(campo);
    await u.type(campo, "Saia que gira");
    await u.click(within(headline).getByRole("button", { name: "Salvar" }));
    expect(cliente.salvarTextos).toHaveBeenLastCalledWith("v1", "headline", { hist: ["Saia linda", "Saia que gira"], i: 1, alts: ["Gira demais"] }, { acao: "editar", antes: "Saia linda", depois: "Saia que gira" });
  });

  it("Reescrever com o Staffy adiciona uma versão", async () => {
    const u = userEvent.setup();
    montar();
    const legenda = screen.getByRole("group", { name: "Legenda" });
    await u.click(within(legenda).getByRole("button", { name: "Reescrever com o Staffy" }));
    expect(cliente.pedirIA).toHaveBeenCalledWith("v1", "legenda");
    expect(await within(legenda).findByText("Gira e balança 💃")).toBeInTheDocument();
    expect(cliente.salvarTextos).toHaveBeenLastCalledWith("v1", "legenda", { hist: ["Vem ver", "Gira e balança 💃"], i: 1 }, { acao: "ia", antes: "Vem ver", depois: "Gira e balança 💃" });
  });

  it("Reescrever com o Staffy que chega depois de uma edição não apaga a edição", async () => {
    const u = userEvent.setup();
    let soltar: (t: string) => void = () => {};
    cliente.pedirIA.mockImplementationOnce(() => new Promise<string>((r) => (soltar = r)));
    montar();
    const legenda = screen.getByRole("group", { name: "Legenda" });
    await u.click(within(legenda).getByRole("button", { name: "Reescrever com o Staffy" }));
    await u.click(within(legenda).getByRole("button", { name: "Editar" }));
    await u.clear(within(legenda).getByRole("textbox"));
    await u.type(within(legenda).getByRole("textbox"), "Minha");
    await u.click(within(legenda).getByRole("button", { name: "Salvar" }));
    await act(async () => soltar("Da IA"));
    expect(cliente.salvarTextos).toHaveBeenLastCalledWith("v1", "legenda", { hist: ["Vem ver", "Minha", "Da IA"], i: 2 }, { acao: "ia", antes: "Minha", depois: "Da IA" });
  });

  it("mudança recusada pelo servidor sai da fila e não trava as seguintes", async () => {
    const u = userEvent.setup();
    cliente.salvarRevisao.mockRejectedValueOnce(Object.assign(new Error("x"), { status: 400 }));
    montar();
    await u.click(screen.getByRole("button", { name: "Aprovar" }));
    expect(await screen.findByText(/não foi aceita/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Aprovar" }));
    expect(cliente.salvarRevisao).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/não salvo/)).not.toBeInTheDocument();
  });

  it("copiar legenda + hashtags", async () => {
    const u = userEvent.setup();
    const escrever = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escrever }, configurable: true });
    montar();
    await u.click(screen.getByRole("button", { name: "Copiar legenda + hashtags" }));
    expect(escrever).toHaveBeenCalledWith("Vem ver\n\n#saia #midi");
  });

  it("falha ao salvar mostra não salvo; tentar de novo reenvia", async () => {
    const u = userEvent.setup();
    cliente.salvarRevisao.mockRejectedValueOnce(new Error("rede"));
    montar();
    await u.click(screen.getByRole("button", { name: "Aprovar" }));
    expect(await screen.findByText(/não salvo/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(cliente.salvarRevisao).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/não salvo/)).not.toBeInTheDocument();
  });

  it("concluir chama o servidor e mostra as contagens", async () => {
    const u = userEvent.setup();
    const recarregar = montar("validando", [video(1, { status: "aprovado" }), video(2, { status: "reprovado", motivo: "x" })]);
    await u.click(screen.getByRole("button", { name: "Concluir revisão" }));
    expect(cliente.concluirRevisao).toHaveBeenCalledWith("s1");
    expect(recarregar).toHaveBeenCalled();
    expect(screen.getByText("Total 2 · Aprovados 1 · Reprovados 1 · Postados 0")).toBeInTheDocument();
  });

  it("cronômetro desconta as pausas e pausa ao sair da tela", async () => {
    const agora = Date.now();
    render(
      <Revisao
        sessao={sessao("validando", { val_ini: agora - 3_600_000, pausas: { val: [[agora - 3_500_000, agora - 120_000]] } })}
        videos={[video(1)]}
        podeEditar
        aoMudarEtapa={vi.fn()}
      />,
    );
    expect(screen.getByText(/Revisão 3:4\d/)).toBeInTheDocument();
    expect(cliente.pausarRevisao).toHaveBeenCalledWith("s1", false);
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cliente.pausarRevisao).toHaveBeenLastCalledWith("s1", true);
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  it("mentora só vê", () => {
    montar("validando", [video(1)], false);
    expect(screen.queryByRole("button", { name: "Aprovar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copiar legenda + hashtags" })).toBeInTheDocument();
  });

  it("revisão: barra fixa e conteúdo com respiro embaixo", () => {
    const { container } = render(<Revisao sessao={sessao("validando")} videos={[video(1), video(2)]} podeEditar aoMudarEtapa={vi.fn()} />);
    const barra = container.querySelector(".cs-actionbar.rev-barra")!;
    expect(barra).not.toBeNull();
    const botoes = within(barra as HTMLElement).getAllByRole("button").map((b) => b.textContent);
    expect(botoes).toEqual(["Reprovar", "Aprovar"]);
    const rodape = container.querySelector("section.rev > .rev-rodape")!;
    expect(rodape.contains(barra)).toBe(true);
    expect(container.querySelector("section.rev")!.lastElementChild).toBe(rodape);
  });

  it("reprovar abre o motivo dentro do rodapé fixo", async () => {
    const u = userEvent.setup();
    montar();
    await u.click(screen.getByRole("button", { name: "Reprovar" }));
    const motivo = screen.getByLabelText("Motivo da reprovação");
    expect(motivo.closest(".rev-rodape")).not.toBeNull();
    expect(motivo).toHaveFocus();
  });

  it("aviso aparece junto da barra fixa", async () => {
    const u = userEvent.setup();
    montar("validando", [video(1, { textos: { headline: { hist: ["Saia linda"], i: 0, alts: [] }, legenda: slot("Vem ver"), hashtags: slot("#saia") } })]);
    await u.click(within(screen.getByRole("group", { name: "Headline" })).getByRole("button", { name: "Outra versão" }));
    expect(screen.getByText(/Sem mais opções prontas/).closest(".rev-rodape")).not.toBeNull();
  });

  it("bolinhas: seletor Vídeo 3 de 22", async () => {
    const u = userEvent.setup();
    const muitos = Array.from({ length: 22 }, (_, i) => video(i + 1));
    montar("validando", muitos);
    const nav = screen.getByRole("navigation", { name: "Vídeos da sessão" });
    expect(nav).toHaveClass("rev-bolinhas");
    await u.click(within(nav).getByRole("button", { name: "Vídeo 3" }));
    expect(screen.getByText("Vídeo 3 de 22")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Próximo vídeo" }));
    expect(screen.getByText("Vídeo 4 de 22")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Vídeo anterior" }));
    expect(screen.getByText("Vídeo 3 de 22")).toBeInTheDocument();
  });

  it("textos sem símbolo nem emoji", () => {
    const { container } = render(<Revisao sessao={sessao("validando")} videos={[video(1, { status: "aprovado" }), video(2)]} podeEditar aoMudarEtapa={vi.fn()} />);
    const textos = Array.from(container.querySelectorAll("button")).map((b) => b.textContent ?? "").join(" ") + " " + container.textContent;
    expect(textos).not.toMatch(/[◀▶✓✗✨✎]/u);
  });

  it("Concluir revisão com contorno: o único botão escuro é Aprovar", () => {
    montar();
    expect(screen.getByRole("button", { name: "Concluir revisão" })).toHaveClass("cs-btn-secondary");
    expect(screen.getByRole("button", { name: "Aprovar" })).toHaveClass("cs-btn-primary");
  });

  it("19: placar com total, aprovados, reprovados e postados", () => {
    montar("validando", [video(1, { status: "aprovado", postadoEm: "2026-12-05T12:00:00-03:00" }), video(2, { status: "aprovado" }), video(3)]);
    expect(screen.getByText("Total 3 · Aprovados 2 · Reprovados 0 · Postados 1")).toBeInTheDocument();
  });
  it("19: bolinhas quebram linha (sem fileira rolável)", () => {
    montar();
    const nav = screen.getByRole("navigation", { name: "Vídeos da sessão" });
    expect(nav).toHaveClass("rev-bolinhas-grade");
    expect(nav).not.toHaveAttribute("data-rolavel");
  });
  it("19: aprovado sem postar é lilás e postado é verde com ✓", () => {
    montar("validando", [video(1), video(2, { status: "aprovado" }), video(3, { status: "aprovado", postadoEm: "2026-12-05T12:00:00-03:00" })]);
    const nav = screen.getByRole("navigation", { name: "Vídeos da sessão" });
    const b2 = within(nav).getByRole("button", { name: "Vídeo 2, aprovado, falta postar" });
    const b3 = within(nav).getByRole("button", { name: "Vídeo 3, postado" });
    expect(b2).toHaveClass("rev-aprovado");
    expect(b3).toHaveClass("rev-postado");
    expect(b3.querySelector("[aria-hidden='true']")).not.toBeNull();
  });

  it("19 (revisão): postado e depois reprovado mostra reprovado e não conta como postado", () => {
    montar("validando", [video(1, { status: "reprovado", motivo: "x", postadoEm: "2026-12-05T12:00:00-03:00" }), video(2, { status: "aprovado" })]);
    expect(screen.getByText("Total 2 · Aprovados 1 · Reprovados 1 · Postados 0")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Vídeos da sessão" });
    expect(within(nav).getByRole("button", { name: "Vídeo 1, reprovado" })).toHaveClass("rev-reprovado");
  });
  it("19 (revisão): servidor que não marcou nada desfaz e avisa", async () => {
    const u = userEvent.setup();
    cliente.postar.mockResolvedValueOnce({ mudaram: 0 });
    montar("validando", [video(1, { status: "aprovado" })]);
    await u.click(screen.getByRole("button", { name: "Marquei que postei" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Marcar como postado" }));
    expect(await screen.findByText("Não consegui marcar. Tente de novo.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Marquei que postei" })).toBeEnabled();
  });
  it("19: Marquei que postei fica desabilitado até aprovar, com a dica", () => {
    montar();
    expect(screen.getByRole("button", { name: "Marquei que postei" })).toBeDisabled();
    expect(screen.getByText("Aprove o vídeo para marcar como postado.")).toBeInTheDocument();
  });
  it("19: aprovado abre a data com hoje e chama postar", async () => {
    const u = userEvent.setup();
    montar("validando", [video(1, { status: "aprovado" })]);
    await u.click(screen.getByRole("button", { name: "Marquei que postei" }));
    const dialogo = await screen.findByRole("dialog");
    await u.click(within(dialogo).getByRole("button", { name: "Marcar como postado" }));
    expect(cliente.postar).toHaveBeenCalledWith(["v1"], expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
    expect(await screen.findByRole("button", { name: /^Postado em \d{2}\/\d{2}$/ })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Vídeos da sessão" }).querySelector(".rev-postado")).not.toBeNull();
  });
  it("19: postado permite trocar a data ou desmarcar", async () => {
    const u = userEvent.setup();
    montar("validando", [video(1, { status: "aprovado", postadoEm: "2026-12-05T12:00:00-03:00" })]);
    await u.click(screen.getByRole("button", { name: "Postado em 05/12" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Desmarcar" }));
    expect(cliente.postar).toHaveBeenCalledWith(["v1"], null);
    expect(await screen.findByRole("button", { name: "Marquei que postei" })).toBeEnabled();
  });
  it("19: mentora não vê o botão de postado", () => {
    montar("validando", [video(1, { status: "aprovado" })], false);
    expect(screen.queryByRole("button", { name: "Marquei que postei" })).not.toBeInTheDocument();
  });
  it("19: falha ao marcar volta o estado e avisa", async () => {
    const u = userEvent.setup();
    cliente.postar.mockRejectedValueOnce(new Error("x"));
    montar("validando", [video(1, { status: "aprovado" })]);
    await u.click(screen.getByRole("button", { name: "Marquei que postei" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Marcar como postado" }));
    expect(await screen.findByText("Não consegui marcar. Tente de novo.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Marquei que postei" })).toBeEnabled();
  });

  it("bloco Postar com salvar e copiar", () => {
    montar();
    const postar = screen.getByRole("group", { name: "Postar" });
    expect(within(postar).getByRole("button", { name: "Salvar no iPhone" })).toBeInTheDocument();
    expect(within(postar).getByRole("button", { name: "Copiar legenda + hashtags" })).toBeInTheDocument();
  });

  it("Salvar no iPhone chama o menu do aparelho", async () => {
    const u = userEvent.setup();
    const { salvarNoIphone } = await import("@/lib/revisao/salvar");
    montar();
    await act(async () => u.click(screen.getByRole("button", { name: "Salvar no iPhone" })));
    expect(salvarNoIphone).toHaveBeenCalledWith({ id: "v1", nome: "saia-1" }, "video");
  });
});

describe("edições (07h)", () => {
  it("mostra qual edição e leva para a outra", () => {
    render(<SeletorEdicao edicoes={[{ chave: "sem-job", numero: 1 }, { chave: "j1", numero: 2 }]} atual="j1" />);
    expect(screen.getByText("Edição 2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver Edição 1" })).toHaveAttribute("href", "?edicao=sem-job");
  });
  it("uma edição só: nada a escolher", () => {
    render(<SeletorEdicao edicoes={[{ chave: "j1", numero: 1 }]} atual="j1" />);
    expect(screen.queryByText(/Edição 1 de/)).not.toBeInTheDocument();
  });
});
