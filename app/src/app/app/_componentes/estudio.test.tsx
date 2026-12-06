import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ItemJson } from "@/lib/agenda/json";
import { paraUtc } from "@/lib/agenda/tempo";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/app" }));
const chamar = vi.fn(async () => ({ ok: true as const }));
vi.mock("@/lib/agenda/cliente", () => ({ chamarAgenda: (...a: unknown[]) => chamar(...(a as [])) }));

import { FichaCompromisso } from "./FichaCompromisso";
import { FraseDoDia } from "./FraseDoDia";
import { Historico } from "./Historico";
import { VisaoSemana } from "../agenda/_componentes/VisaoSemana";

const item = (extra: Partial<ItemJson> = {}): ItemJson => ({
  chave: "s1:1:o", dia: "2026-12-01", tipo: "live", titulo: "Live", inicio: paraUtc("2026-12-01", "20:00").toISOString(), fim: paraUtc("2026-12-01", "21:00").toISOString(),
  diaInteiro: false, status: null, movida: false, visibilidade: "equipe", avisoMin: null, produtoId: null, origem: "compromisso", serieId: "s1",
  inicioOriginal: paraUtc("2026-12-01", "20:00").toISOString(), recorrente: true, feita: false, sessaoId: null, sessaoStatus: null, rrule: "FREQ=WEEKLY;BYDAY=TU", observacao: null,
  serieInicio: paraUtc("2026-11-24", "20:00").toISOString(), serieFim: paraUtc("2026-11-24", "21:00").toISOString(), ...extra,
});

describe("FraseDoDia", () => {
  it("mostra uma linha e abre o quadro com a frase inteira, a referência e a aplicação", async () => {
    render(<FraseDoDia frase={{ dia: "2026-12-02", tipo: "versiculo", texto: "O SENHOR é o meu pastor; nada me faltará.", referencia: "Salmos 23:1", aplicacao: "Respire antes de gravar." }} />);
    await userEvent.click(screen.getByRole("button", { name: /O SENHOR é o meu pastor/ }));
    const quadro = screen.getByRole("dialog");
    expect(within(quadro).getByText("Salmos 23:1")).toBeInTheDocument();
    expect(within(quadro).getByText("Respire antes de gravar.")).toBeInTheDocument();
    expect(screen.queryByText(/frase do dia/i)).toBeNull();
  });
});

describe("Historico", () => {
  const sessoes = [
    { id: "s1", produtoId: "a", status: "validado", criadaEm: "2026-11-24T10:00:00Z", teste: false, naLixeira: false, tipo: "normal" },
    { id: "s2", produtoId: "b", status: "preparando", criadaEm: "2026-11-30T10:00:00Z", teste: false, naLixeira: false, tipo: "normal" },
  ];
  const videos = [{ id: "v", sessaoId: "s1", status: "aprovado", postado: true, temCapa: true, criadoEm: "2026-11-24T10:00:00Z", naLixeira: false, arquivado: false }];
  it("filtros trocam a lista", async () => {
    render(<Historico sessoes={sessoes} videos={videos} nomes={{ a: "Vestido", b: "Blusa" }} />);
    expect(screen.getByText("Blusa")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Postados" }));
    expect(screen.queryByText("Blusa")).toBeNull();
    expect(screen.getByText("Vestido")).toBeInTheDocument();
  });
  it("abrir uma sessão do histórico leva à tela dela", async () => {
    render(<Historico sessoes={sessoes} videos={videos} nomes={{ a: "Vestido", b: "Blusa" }} />);
    await userEvent.click(screen.getByText("Blusa"));
    expect(screen.getByRole("link", { name: "Abrir a sessão" })).toHaveAttribute("href", "/app/sessao/s2");
  });
});

describe("FichaCompromisso", () => {
  const base = { produtos: [{ id: "p", nome: "Vestido" }], aoFechar: vi.fn() };
  it("treino novo: equipe e aviso desligados; ligar o aviso mostra 15 min", async () => {
    render(<FichaCompromisso aberto novo={{ tipo: "treino", dia: "2026-12-02", hora: "07:00" }} agora={new Date("2026-12-02T09:00:00Z")} {...base} />);
    expect(screen.getByRole("switch", { name: /Mostrar para a equipe/ })).not.toBeChecked();
    const aviso = screen.getByRole("switch", { name: /Me avisar/ });
    expect(aviso).not.toBeChecked();
    await userEvent.click(aviso);
    expect(screen.getByRole("combobox", { name: /Quanto tempo antes/ })).toHaveValue("15");
  });
  it("mudar o início leva o fim junto (mantém a duração); fim antes do início não salva", async () => {
    chamar.mockClear();
    render(<FichaCompromisso aberto novo={{ tipo: "treino", dia: "2026-12-02", hora: "09:00" }} agora={new Date("2026-12-02T09:00:00Z")} {...base} />);
    const ini = screen.getByLabelText("Começa");
    await userEvent.clear(ini);
    await userEvent.type(ini, "16:00");
    expect(screen.getByLabelText("Termina")).toHaveValue("17:00");
    expect(screen.getByLabelText("Termina")).toHaveAttribute("min", "16:01");
    const fim = screen.getByLabelText("Termina");
    await userEvent.clear(fim);
    await userEvent.type(fim, "15:50");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(chamar).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("O fim precisa ser depois do início.");
  });
  it("avisa quando o horário do aviso já passou", async () => {
    render(<FichaCompromisso aberto novo={{ tipo: "live", dia: "2026-12-02", hora: "09:00" }} agora={paraUtc("2026-12-02", "16:44")} {...base} />);
    await userEvent.click(screen.getByRole("switch", { name: /Me avisar/ }));
    expect(screen.getByText("Esse horário já passou: o aviso não vai chegar.")).toBeInTheDocument();
  });
  it("editar uma série pergunta o alcance antes de salvar", async () => {
    chamar.mockClear();
    render(<FichaCompromisso aberto item={item()} agora={new Date("2026-11-30T12:00:00Z")} {...base} />);
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(chamar).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Todos" }));
    expect(chamar).toHaveBeenCalledWith("editar", expect.objectContaining({ id: "s1", escopo: "todas" }));
    const corpo = (chamar.mock.calls[0] as unknown[])[1] as { dados: { inicio: string } };
    expect(corpo.dados.inicio).toBe(paraUtc("2026-11-24", "20:00").toISOString());
  });
  it("compromisso único: mudar o dia vale (não usa o início da série)", async () => {
    chamar.mockClear();
    const unico = item({ recorrente: false, rrule: null, serieInicio: paraUtc("2026-12-01", "20:00").toISOString() });
    render(<FichaCompromisso aberto item={unico} agora={new Date("2026-11-30T12:00:00Z")} {...base} />);
    const dia = screen.getByLabelText("Dia");
    await userEvent.clear(dia);
    await userEvent.type(dia, "2026-12-04");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    const corpo = (chamar.mock.calls[0] as unknown[])[1] as { dados: { inicio: string } };
    expect(corpo.dados.inicio).toBe(paraUtc("2026-12-04", "20:00").toISOString());
  });
  it("ocorrência movida: marcar usa a nova data como chave; a original adiada não mostra os botões", async () => {
    chamar.mockClear();
    const movida = item({ movida: true, inicio: paraUtc("2026-12-02", "19:00").toISOString(), fim: paraUtc("2026-12-02", "20:00").toISOString() });
    const { unmount } = render(<FichaCompromisso aberto item={movida} agora={new Date("2026-12-03T12:00:00Z")} {...base} />);
    await userEvent.click(screen.getByRole("button", { name: "Aconteceu" }));
    expect(chamar).toHaveBeenCalledWith("marcar", { id: "s1", inicioOriginal: movida.inicio, status: "aconteceu" });
    unmount();
    render(<FichaCompromisso aberto item={item({ status: "adiado" })} agora={new Date("2026-12-03T12:00:00Z")} {...base} />);
    expect(screen.queryByRole("button", { name: "Aconteceu" })).toBeNull();
    expect(screen.getByText(/adiado/i)).toBeInTheDocument();
  });
  it("Aconteceu / Adiei / Cancelei só depois do horário", () => {
    const { rerender } = render(<FichaCompromisso aberto item={item()} agora={new Date("2026-12-01T12:00:00Z")} {...base} />);
    expect(screen.queryByRole("button", { name: "Aconteceu" })).toBeNull();
    rerender(<FichaCompromisso aberto item={item()} agora={new Date("2026-12-02T12:00:00Z")} {...base} />);
    expect(screen.getByRole("button", { name: "Aconteceu" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adiei" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelei" })).toBeInTheDocument();
  });
});

describe("VisaoSemana", () => {
  it("põe o bloco de 09:30 às 11:00 na terça, na altura certa", () => {
    const g = item({ chave: "g", tipo: "gravacao", titulo: "Gravar vestido", inicio: paraUtc("2026-12-01", "09:30").toISOString(), fim: paraUtc("2026-12-01", "11:00").toISOString() });
    render(<VisaoSemana segunda="2026-11-30" itens={[g]} agora={new Date("2026-12-01T10:00:00Z")} aoAbrir={() => {}} aoCriar={() => {}} />);
    const bloco = screen.getByRole("button", { name: /Gravar vestido/ });
    expect(bloco.closest("[data-dia]")?.getAttribute("data-dia")).toBe("2026-12-01");
    expect(bloco.style.top).toBe(`calc(${(9.5 - 6) * 48}px)`);
    expect(bloco.style.height).toBe(`calc(${1.5 * 48}px)`);
  });
  it("evento de 15 min tem a altura real no cálculo (o mínimo de toque vem do CSS)", () => {
    const g = item({ chave: "c", tipo: "treino", titulo: "Café", inicio: paraUtc("2026-12-01", "09:00").toISOString(), fim: paraUtc("2026-12-01", "09:15").toISOString() });
    render(<VisaoSemana segunda="2026-11-30" itens={[g]} agora={new Date("2026-12-01T10:00:00Z")} aoAbrir={() => {}} aoCriar={() => {}} />);
    expect(screen.getByRole("button", { name: /Café/ }).style.height).toBe("calc(16px)");
  });
});
