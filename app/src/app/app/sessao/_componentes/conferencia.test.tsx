// 26: conferência do roteiro — painel com nota, justificativa, critérios e sugestões; pergunta antes de gravar.
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assinatura, type Conferencia } from "@/lib/conferencia/conferencia";
import type { Sessao } from "@/lib/preparacao/tipos";
import type { Acao } from "@/lib/preparacao/acoes";
import { ConferenciaPainel } from "./ConferenciaPainel";
import { PainelPlano } from "./PainelPlano";
import { useConferencia } from "./useConferencia";

const slot = (texto: string) => ({ hist: [{ texto }], i: 0 });
const sessao = (o: Partial<Sessao> = {}) =>
  ({
    id: "s1",
    status: "preparando",
    produto_id: "p",
    ganchos: [slot("G0"), slot("G1")],
    ctas: [slot("C0")],
    modulos: [{ texto: "M0", obrig: false }],
    mod_sel: [0],
    nvid: 4,
    ...o,
  }) as unknown as Sessao;
const conf = (s: Sessao, o: Partial<Conferencia> = {}): Conferencia => ({
  nota: 6.5,
  justificativa: "Os ganchos prendem, mas o corpo não mostra o teste.",
  criterios: [
    { chave: "ganchos", nota: 8, frase: "Prendem." },
    { chave: "entrega", nota: 5, frase: "Falta o teste." },
    { chave: "historia", nota: 6, frase: "Ok." },
    { chave: "ctas", nota: 7, frase: "Bons." },
  ],
  variedade: "G0 e G1 começam igual.",
  problemas: [],
  sugestoes: [
    {
      id: "a",
      kind: "ganchos",
      k: 1,
      atual: "G1",
      texto: "G1 melhor",
      porque: "Mais direto",
      ganho: true,
      estado: "aberta",
    },
    {
      id: "b",
      kind: "modulos",
      k: null,
      atual: "",
      texto: "Amassa e solta",
      porque: "Entrega o teste",
      ganho: false,
      estado: "aceita",
    },
  ],
  marcas: [],
  em: Date.parse("2026-12-10T17:20:00Z"),
  assinatura: assinatura(s),
  parcial: false,
  ...o,
});

afterEach(() => vi.unstubAllGlobals());

describe("ConferenciaPainel (26)", () => {
  it("nota com justificativa, critérios, aviso de variedade e sugestões (a que mais sobe a nota marcada)", async () => {
    const aoDecidir = vi.fn();
    render(<ConferenciaPainel c={conf(sessao())} podeEditar aoDecidir={aoDecidir} />);
    expect(screen.getByText("6,5")).toBeInTheDocument();
    expect(screen.getByText("Os ganchos prendem, mas o corpo não mostra o teste.")).toBeInTheDocument();
    expect(screen.getByText("Corpo entrega a promessa")).toBeInTheDocument();
    expect(screen.getByText("G0 e G1 começam igual.")).toBeInTheDocument();
    const lista = screen.getAllByRole("listitem").filter((li) => li.querySelector(".conf-sug"));
    expect(within(lista[0]).getByText("Mais sobe a nota")).toBeInTheDocument();
    expect(within(lista[0]).getByText("Gancho 2")).toBeInTheDocument();
    await userEvent.click(within(lista[0]).getByRole("button", { name: /^Aceitar/ }));
    expect(aoDecidir).toHaveBeenCalledWith("a", true);
    await userEvent.click(within(lista[0]).getByRole("button", { name: /^Recusar/ }));
    expect(aoDecidir).toHaveBeenCalledWith("a", false);
    expect(within(lista[1]).getByText("Módulo novo")).toBeInTheDocument();
    expect(within(lista[1]).getByText("Aceita")).toBeInTheDocument();
    expect(within(lista[1]).queryByRole("button", { name: /^Aceitar/ })).toBeNull();
  });
  it("mentora vê sem botões; parcial explica que as sugestões não vieram", () => {
    render(
      <ConferenciaPainel
        c={conf(sessao(), {
          parcial: true,
          sugestoes: [],
          problemas: [{ kind: "ctas", k: 0, problema: "CTA fraco" }],
        })}
        podeEditar={false}
        aoDecidir={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("CTA fraco")).toBeInTheDocument();
    expect(screen.getByText(/as sugestões não vieram/)).toBeInTheDocument();
  });
});

describe("revisão (29)", () => {
  it("botões dizem de qual item são e o foco vai para a próxima sugestão", async () => {
    const aoDecidir = vi.fn();
    render(<ConferenciaPainel c={conf(sessao())} podeEditar aoDecidir={aoDecidir} />);
    const aceitar = screen.getByRole("button", { name: "Aceitar sugestão do Gancho 2" });
    expect(screen.getByRole("button", { name: "Recusar sugestão do Gancho 2" })).toBeInTheDocument();
    await userEvent.click(aceitar);
    expect(aoDecidir).toHaveBeenCalledWith("a", true);
    expect(document.activeElement?.closest(".conf-sug")).not.toBe(aceitar.closest(".conf-sug"));
  });
  it("problema sem sugestão aparece em Ainda vale olhar; sem nada, Nada para ajustar", () => {
    const c = conf(sessao(), { sugestoes: [], problemas: [{ kind: "ctas", k: 0, problema: "CTA fraco" }] });
    const { unmount } = render(<ConferenciaPainel c={c} podeEditar aoDecidir={vi.fn()} />);
    expect(screen.getByText("Ainda vale olhar")).toBeInTheDocument();
    expect(screen.getByText("CTA fraco")).toBeInTheDocument();
    expect(screen.queryByText(/Nada para ajustar/)).toBeNull();
    unmount();
    render(<ConferenciaPainel c={conf(sessao(), { sugestoes: [], problemas: [] })} podeEditar aoDecidir={vi.fn()} />);
    expect(screen.getByText(/Nada para ajustar/)).toBeInTheDocument();
  });
  it("conferência guardada inválida não aparece no plano", () => {
    render(<PainelPlano sessao={{ ...sessao(), conferencia: { nota: "x" } } as Sessao} podeEditar aoComecar={vi.fn()} aoMudar={vi.fn()} />);
    expect(screen.queryByText(/conferido às/)).toBeNull();
  });
});

describe("PainelPlano com a conferência (26)", () => {
  it("botão Conferir roteiro e a última nota, marcada como desatualizada quando mudou", async () => {
    const aoConferir = vi.fn();
    const s = sessao();
    const { rerender } = render(<PainelPlano sessao={{ ...s, conferencia: conf(s) }} podeEditar aoComecar={vi.fn()} aoMudar={vi.fn()} aoConferir={aoConferir} />);
    expect(screen.getByText(/Nota 6,5 · conferido às/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ver a conferência/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Conferir roteiro" }));
    expect(aoConferir).toHaveBeenCalled();
    const mudou = sessao({ ctas: [slot("C novo")] });
    rerender(<PainelPlano sessao={{ ...mudou, conferencia: conf(s) }} podeEditar aoComecar={vi.fn()} aoMudar={vi.fn()} aoConferir={aoConferir} />);
    expect(screen.getByText(/desatualizada/)).toBeInTheDocument();
  });
  it("I5: com aoVerConferencia a nota vira botão que abre a conferência guardada (também para a mentora)", async () => {
    const ver = vi.fn();
    const s = sessao();
    render(<PainelPlano sessao={{ ...s, conferencia: conf(s) }} podeEditar={false} aoComecar={vi.fn()} aoMudar={vi.fn()} aoVerConferencia={ver} />);
    await userEvent.click(screen.getByRole("button", { name: /Ver a conferência/ }));
    expect(ver).toHaveBeenCalled();
  });
});

function Harness({
  s,
  gravar,
  despachar = vi.fn<(a: Acao) => unknown>(),
  salvar = vi.fn(async () => {}),
}: {
  s: Sessao;
  gravar(): void;
  despachar?: (a: Acao) => unknown;
  salvar?: () => Promise<void>;
}) {
  const c = useConferencia({
    sessao: s,
    despachar,
    salvarAgora: salvar,
    podeEditar: true,
  });
  return (
    <>
      <button type="button" onClick={() => c.antesDeGravar(gravar)}>
        gravar
      </button>
      <button type="button" onClick={() => void c.conferir()}>
        conferir
      </button>
      <button type="button" onClick={() => c.ver()}>
        ver
      </button>
      {c.elementos}
    </>
  );
}

describe("useConferencia (26)", () => {
  it("sem conferir: pergunta uma vez; Gravar assim mesmo grava e não pergunta de novo", async () => {
    const gravar = vi.fn();
    render(<Harness s={sessao()} gravar={gravar} />);
    await userEvent.click(screen.getByRole("button", { name: "gravar" }));
    expect(screen.getByText("Quer conferir o roteiro antes de gravar?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Gravar assim mesmo" }));
    expect(gravar).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "gravar" }));
    expect(gravar).toHaveBeenCalledTimes(2);
  });
  it("conferência em dia: grava direto", async () => {
    const gravar = vi.fn();
    const s = sessao();
    render(<Harness s={{ ...s, conferencia: conf(s) }} gravar={gravar} />);
    await userEvent.click(screen.getByRole("button", { name: "gravar" }));
    expect(gravar).toHaveBeenCalledTimes(1);
  });
  it("conferir: salva antes, chama a IA, guarda o resultado e abre o painel", async () => {
    const s = sessao();
    const salvar = vi.fn(async () => {});
    const despachar = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ conferencia: conf(s) }), {
            status: 200,
          }),
      ),
    );
    render(<Harness s={s} gravar={vi.fn()} salvar={salvar} despachar={despachar} />);
    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "conferir" }));
    });
    expect(salvar).toHaveBeenCalled();
    expect(despachar).toHaveBeenCalledWith({
      t: "conferencia",
      dados: expect.objectContaining({ nota: 6.5 }),
    });
    expect(await screen.findByRole("dialog", { name: "Conferência do roteiro" })).toBeInTheDocument();
  });
  it("I3: manda a versão que a tela vê; 409 desatualizada salva de novo e tenta outra vez", async () => {
    const s = sessao();
    const salvar = vi.fn(async () => {});
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ erro: "desatualizada" }), { status: 409 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ conferencia: conf(s) }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    const despachar = vi.fn();
    render(<Harness s={s} gravar={vi.fn()} salvar={salvar} despachar={despachar} />);
    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "conferir" }));
    });
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ sessaoId: s.id, assinatura: assinatura(s) });
    expect(f).toHaveBeenCalledTimes(2);
    expect(salvar).toHaveBeenCalledTimes(2);
    expect(despachar).toHaveBeenCalledWith(expect.objectContaining({ t: "conferencia" }));
  });
  it("I5: ver a conferência guardada abre o painel sem chamar a IA", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const s = sessao();
    render(<Harness s={{ ...s, conferencia: conf(s) }} gravar={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "ver" }));
    expect(await screen.findByRole("dialog", { name: "Conferência do roteiro" })).toBeInTheDocument();
    expect(screen.getByText("Os ganchos prendem, mas o corpo não mostra o teste.")).toBeInTheDocument();
    expect(f).not.toHaveBeenCalled();
  });
  it("I8: dois cliques seguidos em conferir fazem uma chamada só", async () => {
    const s = sessao();
    let solta: (r: Response) => void = () => {};
    const f = vi.fn(() => new Promise<Response>((ok) => (solta = ok)));
    vi.stubGlobal("fetch", f);
    const r = render(<Harness s={s} gravar={vi.fn()} />);
    const botao = r.getByRole("button", { name: "conferir" });
    await act(async () => {
      botao.click();
      botao.click();
    });
    await act(async () => solta(new Response(JSON.stringify({ conferencia: conf(s) }), { status: 200 })));
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("erro da IA aparece sem travar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ erro: "limite" }), { status: 429 })),
    );
    render(<Harness s={sessao()} gravar={vi.fn()} />);
    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "conferir" }));
    });
    expect(await screen.findByText("Você usou muitas vezes nesta hora. Tente de novo daqui a pouco.")).toBeInTheDocument();
  });
});
