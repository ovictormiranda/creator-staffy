import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PaginaProduto as Dados } from "@/lib/produtos/pagina";

const refresh = vi.fn();
const replace = vi.fn();
const push = vi.fn();
vi.mock("@/lib/produtos/reduzir", () => ({ reduzirImagem: vi.fn(async () => new Blob(["j"], { type: "image/jpeg" })) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh, replace }),
  usePathname: () => "/app/produtos/p1",
}));
import { PaginaProduto } from "./PaginaProduto";

const P = "66666666-6666-4666-8666-666666666666";
const dados = (x: Partial<Dados> = {}): Dados => ({
  fotos: 0,
  cabecalho: { nome: "Regata", nicho: "Moda", desde: "20/11", fotoUrl: null },
  marcas: { tenho: true, gravado: true },
  placar: { produzidos: 30, aprovados: 28, postados: 25, faltam: 3 },
  etapa: "revisao",
  curadoria: {
    ganchos: 16,
    modulos: 15,
    ctas: 6,
    origem: "montada pela IA",
    ideias: ["Mostre o caimento."],
    estadoIa: "pronta",
  },
  abrirCuradoriaHref: "/app/sessao/nova?produto=" + P,
  brutos: [
    {
      id: "b1",
      nome: "IMG_1.MOV",
      duracaoS: 312,
      criadoEm: "2026-12-03T13:00:00Z",
      sessaoId: "s1",
      verHref: "/api/media/bruto/b1",
      mandarHref: "/app/sessao/s1",
    },
  ],
  edicoes: [
    {
      chave: "j1",
      titulo: "Sessão 1 de Regata · PRO MAX",
      enviadaEm: "2026-12-04T11:00:00Z",
      videos: 30,
      revisados: 0,
      botao: "Revisar",
      href: "/app/sessao/s1?edicao=j1",
    },
  ],
  textosHref: "/app/acervo?parte=editados&sessao=s1",
  ...x,
});
const props = (x: Partial<Dados> = {}, podeEditar = true) => ({
  produto: { id: P, nome: "Regata", nicho: "Moda" },
  pagina: dados(x),
  podeEditar,
  fotosFalharam: 0,
});

describe("12: edição nova sem vídeo", () => {
  it("mostra a situação no lugar da contagem e o botão Ver", () => {
    render(<PaginaProduto {...props({ edicoes: [{ chave: "j2", titulo: "Sessão 1 de Regata · PRO MAX", enviadaEm: "2026-12-05T10:00:00Z", videos: 0, revisados: 0, situacao: "precisou de ajuda", botao: "Ver", href: "/app/sessao/s1" }] })} />);
    expect(screen.getByText("05/12 · precisou de ajuda")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver" })).toHaveAttribute("href", "/app/sessao/s1");
  });
});

describe("11: fotos do produto", () => {
  beforeEach(() => (refresh.mockClear(), vi.unstubAllGlobals()));
  it("avisa as fotos que não subiram", () => {
    render(<PaginaProduto {...props()} fotosFalharam={2} />);
    expect(screen.getByText("2 fotos não subiram. Você pode mandar de novo aqui.")).toBeInTheDocument();
  });
  it("uma só: frase no singular", () => {
    render(<PaginaProduto {...props()} fotosFalharam={1} />);
    expect(screen.getByText("1 foto não subiu. Você pode mandar de novo aqui.")).toBeInTheDocument();
  });
  it("Adicionar foto sobe e atualiza; com 3 fotos ou mentora não aparece", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ id: "f" }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const { unmount } = render(<PaginaProduto {...props({ fotos: 1 })} fotosFalharam={1} />);
    await userEvent.upload(screen.getByLabelText("Adicionar foto"), new File(["a"], "a.jpg", { type: "image/jpeg" }));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/produtos/fotos", expect.objectContaining({ method: "POST" })));
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/app/produtos/p1"));
    unmount();
    const r = render(<PaginaProduto {...props({ fotos: 3 })} />);
    expect(screen.queryByLabelText("Adicionar foto")).toBeNull();
    r.unmount();
    render(<PaginaProduto {...props({ fotos: 0 }, false)} />);
    expect(screen.queryByLabelText("Adicionar foto")).toBeNull();
  });
});

describe("17: botões do produto com contorno (C1)", () => {
  it("ações do produto não são ghost", () => {
    render(<PaginaProduto {...props({ fotos: 1 })} />);
    expect(screen.getByRole("button", { name: "Editar" })).toHaveClass("cs-btn-secondary");
    expect(screen.getByText("Adicionar foto").closest("label")).toHaveClass("cs-btn-secondary");
    expect(screen.getByRole("link", { name: "Textos" })).toHaveClass("cs-btn-secondary");
  });
});

describe("página do produto", () => {
  beforeEach(() => (refresh.mockClear(), vi.unstubAllGlobals()));
  it("cabeçalho, marcas, placar e faixa da etapa", () => {
    render(<PaginaProduto {...props()} />);
    expect(screen.getByRole("heading", { name: "Regata" })).toBeInTheDocument();
    expect(screen.getByText("Moda · desde 20/11")).toBeInTheDocument();
    expect(screen.queryByText("✓ Tenho")).toBeNull();
    expect(screen.getByText("Gravado")).toBeInTheDocument();
    expect(
      screen.getByText(
        "30 produzidos · 28 aprovados · 25 postados · faltam postar 3",
      ),
    ).toBeInTheDocument();
    const faixa = screen.getByRole("list", { name: "Etapa" });
    expect(within(faixa).getByText("Revisão").closest("li")).toHaveAttribute(
      "aria-current",
      "step",
    );
  });
  it("curadoria: resumo, Abrir e Ideias da IA", () => {
    render(<PaginaProduto {...props()} />);
    expect(
      screen.getByText("16 ganchos · 15 módulos · 6 CTAs · montada pela IA"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abrir" })).toHaveAttribute(
      "href",
      "/app/sessao/nova?produto=" + P,
    );
    expect(
      screen.getByRole("heading", { name: "Ideias da IA" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Mostre o caimento.")).toBeInTheDocument();
  });
  it("montando mostra a frase do Staffy", () => {
    render(
      <PaginaProduto
        {...props({
          curadoria: {
            ganchos: 0,
            modulos: 0,
            ctas: 0,
            origem: null,
            ideias: [],
            estadoIa: "montando",
          },
          abrirCuradoriaHref: null,
        })}
      />,
    );
    expect(
      screen.getByText(
        "Seu Staffy está montando a curadoria do zero pra você.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Abrir" })).toBeNull();
  });
  it("falhou: o Staffy pede ajuda; Pedir para ele tentar de novo chama a rota; Ajudar agora cria manualmente", async () => {
    const fetch = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 202 }),
    );
    vi.stubGlobal("fetch", fetch);
    render(
      <PaginaProduto
        {...props({
          curadoria: {
            ganchos: 0,
            modulos: 0,
            ctas: 0,
            origem: null,
            ideias: [],
            estadoIa: "falhou",
          },
          abrirCuradoriaHref: null,
        })}
      />,
    );
    expect(screen.getByText("Seu Staffy não conseguiu criar a curadoria sozinho e pede sua ajuda.")).toBeInTheDocument();
    expect(screen.getByText("Está ocupada? Ele tenta de novo sozinho. Pode agora? Crie com ele.")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Pedir para ele tentar de novo" }),
    );
    expect(fetch).toHaveBeenCalledWith(
      "/api/produtos/curadoria",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ produtoId: P, de: "ia" }),
      }),
    );
    expect(refresh).toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Ajudar agora" }),
    );
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/produtos/curadoria",
      expect.objectContaining({
        body: JSON.stringify({ produtoId: P, de: "eu" }),
      }),
    );
  });
  it("brutos e edições", () => {
    render(<PaginaProduto {...props()} />);
    expect(
      screen.getByRole("link", { name: "▶ Ver IMG_1.MOV" }),
    ).toHaveAttribute("href", "/api/media/bruto/b1");
    expect(
      screen.getByRole("link", { name: "Mandar para edição" }),
    ).toHaveAttribute("href", "/app/sessao/s1");
    expect(
      screen.getByText("Sessão 1 de Regata · PRO MAX"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("04/12 · 30 vídeos · 0 revisados"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Revisar" })).toHaveAttribute(
      "href",
      "/app/sessao/s1?edicao=j1",
    );
    expect(screen.getByRole("link", { name: "Textos" })).toHaveAttribute(
      "href",
      "/app/acervo?parte=editados&sessao=s1",
    );
  });
  it("mentora não vê ações", () => {
    render(
      <PaginaProduto
        {...props(
          {
            curadoria: {
              ganchos: 0,
              modulos: 0,
              ctas: 0,
              origem: null,
              ideias: [],
              estadoIa: "falhou",
            },
            abrirCuradoriaHref: null,
          },
          false,
        )}
      />,
    );
    expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Pedir para ele tentar de novo" }),
    ).toBeNull();
    expect(
      screen.queryByRole("link", { name: "Mandar para edição" }),
    ).toBeNull();
    expect(screen.queryByRole("link", { name: "Revisar" })).toBeNull();
    expect(screen.getByRole("link", { name: "Ver" })).toHaveAttribute("href", "/app/sessao/s1?edicao=j1");
  });
  it("28: editar cores da roupa salva só quando mudou", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    render(<PaginaProduto {...props()} produto={{ id: P, nome: "Regata", nicho: "Moda", cores: ["preta"] }} />);
    await userEvent.click(screen.getByRole("button", { name: "Editar" }));
    await userEvent.type(screen.getByLabelText("Cores (opcional)"), "branca{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(JSON.parse((fetch.mock.calls[0] as unknown as [string, { body: string }])[1].body)).toEqual({ produtoId: P, nome: "Regata", nicho: "Moda", cores: ["preta", "branca"] });
  });
  it("editar nome e nicho salva", async () => {
    const fetch = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetch);
    render(<PaginaProduto {...props()} />);
    await userEvent.click(screen.getByRole("button", { name: "Editar" }));
    const nome = screen.getByRole("textbox", { name: "Nome" });
    await userEvent.clear(nome);
    await userEvent.type(nome, "Regata nova");
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Nicho" }),
      "Fitness",
    );
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(fetch).toHaveBeenCalledWith(
      "/api/produtos/editar",
      expect.objectContaining({
        body: JSON.stringify({
          produtoId: P,
          nome: "Regata nova",
          nicho: "Fitness",
        }),
      }),
    );
    expect(refresh).toHaveBeenCalled();
  });
  it("20: Excluir produto pede confirmação, manda para a lixeira e volta para Produtos", async () => {
    const u = userEvent.setup();
    const fetch = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    render(<PaginaProduto {...props()} />);
    await u.click(screen.getByRole("button", { name: "Excluir produto" }));
    const d = await screen.findByRole("dialog");
    await u.type(within(d).getByLabelText("Digite excluir para confirmar"), "excluir");
    await u.click(within(d).getByRole("button", { name: "Excluir" }));
    expect(JSON.parse(String((fetch.mock.calls[0] as unknown[])[1] && (fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ acao: "excluir", tipo: "produto", id: P });
    expect(push).toHaveBeenCalledWith("/app/produtos");
  });
  it("20: mentora não vê Excluir produto", () => {
    render(<PaginaProduto {...props({}, false)} />);
    expect(screen.queryByRole("button", { name: "Excluir produto" })).toBeNull();
  });
});
