import { render, screen, within } from "@testing-library/react";
import { hojeLocal } from "@/lib/agenda/tempo";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/produtos/reduzir", () => ({
  reduzirImagem: vi.fn(async () => new Blob(["j"], { type: "image/jpeg" })),
}));
import { ProdutoNovo } from "./ProdutoNovo";

const Q = "77777777-7777-4777-8777-777777777777";
const resp = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status });
const PLACEHOLDER =
  "Ex.: calça pantalona de alfaiataria, cintura alta com elástico atrás, tecido que não amassa, cores preta, bege e marrom, veste do 36 ao 46, R$ 89 no TikTok Shop.";

function rotas() {
  return vi.fn(async (url: string, _init?: RequestInit) =>
    url === "/api/produtos/novo"
      ? resp(200, { id: "novo" })
      : url === "/api/produtos/fotos"
        ? resp(200, { id: "f" })
        : resp(202, { estado: "ok" }),
  );
}
const chamadas = (f: ReturnType<typeof rotas>) =>
  f.mock.calls.map((c) => c[0] as string);

describe("produto novo (09)", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("sem parecido: descrição com o exemplo, fotos e os dois botões; nicho com 6 opções", async () => {
    render(
      <ProdutoNovo
        produtos={[{ id: Q, nome: "Blusa" }]}
        aoCriar={vi.fn()}
        aoCancelar={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Descreva o produto")).toHaveAttribute(
      "placeholder",
      PLACEHOLDER,
    );
    expect(screen.getByLabelText("Fotos (opcional)")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Pedir para o seu Staffy criar",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Criar manualmente",
      }),
    ).toBeInTheDocument();
    for (const n of ["Moda", "Beleza", "Fitness", "Casa", "Livros", "Outro"])
      expect(screen.getByRole("button", { name: n })).toBeInTheDocument();
  });
  it("com parecido: some a descrição e o botão é Criar e copiar a curadoria", async () => {
    const f = rotas();
    vi.stubGlobal("fetch", f);
    const aoCriar = vi.fn();
    render(
      <ProdutoNovo
        produtos={[{ id: Q, nome: "Blusa canelada" }]}
        aoCriar={aoCriar}
        aoCancelar={vi.fn()}
      />,
    );
    await userEvent.type(
      screen.getByLabelText("Nome do produto"),
      "Blusa canelada preta",
    );
    await userEvent.click(screen.getByRole("button", { name: "Produto antigo" }));
    await userEvent.click(
      screen.getByRole("button", { name: /Blusa canelada/ }),
    );
    expect(screen.queryByLabelText("Descreva o produto")).toBeNull();
    expect(screen.queryByLabelText("Fotos (opcional)")).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "Criar e copiar a curadoria" }),
    );
    expect(chamadas(f)).toEqual(["/api/produtos/novo", "/api/roteiro/montar"]);
    expect(f.mock.calls[1][1]).toMatchObject({
      body: JSON.stringify({ produtoId: "novo", de: "parecido" }),
    });
    expect(aoCriar).toHaveBeenCalledWith({
      id: "novo",
      nome: "Blusa canelada preta",
    });
  });
  it("com a IA: cria com a descrição, sobe as fotos uma a uma e pede a curadoria", async () => {
    const f = rotas();
    vi.stubGlobal("fetch", f);
    const aoCriar = vi.fn();
    render(
      <ProdutoNovo produtos={[]} aoCriar={aoCriar} aoCancelar={vi.fn()} />,
    );
    await userEvent.type(
      screen.getByLabelText("Nome do produto"),
      "Calça pantalona",
    );
    await userEvent.click(screen.getByRole("button", { name: "Produto antigo" }));
    await userEvent.type(
      screen.getByLabelText("Descreva o produto"),
      "cintura alta",
    );
    await userEvent.upload(screen.getByLabelText("Fotos (opcional)"), [
      new File(["a"], "a.jpg", { type: "image/jpeg" }),
      new File(["b"], "b.jpg", { type: "image/jpeg" }),
    ]);
    await userEvent.click(
      screen.getByRole("button", {
        name: "Pedir para o seu Staffy criar",
      }),
    );
    expect(chamadas(f)).toEqual([
      "/api/produtos/novo",
      "/api/produtos/fotos",
      "/api/produtos/fotos",
      "/api/produtos/curadoria",
    ]);
    expect(JSON.parse(f.mock.calls[0][1]!.body as string)).toEqual({
      nome: "Calça pantalona",
      nicho: "Moda",
      parecidoId: null,
      descricao: "cintura alta",
      amostra: { controle: "antigo" },
    });
    expect(f.mock.calls[3][1]).toMatchObject({
      body: JSON.stringify({ produtoId: "novo", de: "ia" }),
    });
    expect(aoCriar).toHaveBeenCalledWith({
      id: "novo",
      nome: "Calça pantalona",
    });
  });
  it("28: roupa pede cores; formato escolhido vai com o produto novo; Beleza não vê cores", async () => {
    const f = rotas();
    vi.stubGlobal("fetch", f);
    const { unmount } = render(<ProdutoNovo produtos={[]} aoCriar={vi.fn()} aoCancelar={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Nome do produto"), "Saia midi");
    await userEvent.click(screen.getByRole("button", { name: "Produto antigo" }));
    await userEvent.type(screen.getByLabelText("Cores (opcional)"), "preto{Enter}verde{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Trocar formato" }));
    await userEvent.click(screen.getByRole("radio", { name: /1 peça 3 formas de usar/ }));
    await userEvent.click(screen.getByRole("button", { name: "Pedir para o seu Staffy criar" }));
    expect(JSON.parse(f.mock.calls[0][1]!.body as string)).toMatchObject({ cores: ["preto", "verde"], formato: { formato: "tres_formas", coresModo: "parte" } });
    unmount();
    render(<ProdutoNovo produtos={[]} aoCriar={vi.fn()} aoCancelar={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Beleza" }));
    expect(screen.queryByLabelText("Cores (opcional)")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Trocar formato" }));
    expect(screen.queryByRole("radio", { name: /Provador com corpo real/ })).toBeNull();
  });
  it("28 (revisão): formato que deixou de servir (trocou o nicho) não vai e o produto é criado", async () => {
    const f = rotas();
    vi.stubGlobal("fetch", f);
    render(<ProdutoNovo produtos={[]} aoCriar={vi.fn()} aoCancelar={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Nome do produto"), "Batom matte");
    await userEvent.click(screen.getByRole("button", { name: "Produto antigo" }));
    await userEvent.click(screen.getByRole("button", { name: "Trocar formato" }));
    await userEvent.click(screen.getByRole("radio", { name: /Provador com corpo real/ }));
    await userEvent.click(screen.getByRole("button", { name: "Beleza" }));
    await userEvent.click(screen.getByRole("button", { name: "Pedir para o seu Staffy criar" }));
    expect(JSON.parse(f.mock.calls[0][1]!.body as string)).not.toHaveProperty("formato");
  });
  it("eu mesma: pede a curadoria do banco", async () => {
    const f = rotas();
    vi.stubGlobal("fetch", f);
    render(
      <ProdutoNovo produtos={[]} aoCriar={vi.fn()} aoCancelar={vi.fn()} />,
    );
    await userEvent.type(
      screen.getByLabelText("Nome do produto"),
      "Devocional Mulheres",
    );
    await userEvent.click(screen.getByRole("button", { name: "Produto antigo" }));
    await userEvent.click(screen.getByRole("button", { name: "Livros" }));
    await userEvent.click(
      screen.getByRole("button", {
        name: "Criar manualmente",
      }),
    );
    expect(f.mock.calls.at(-1)![1]).toMatchObject({
      body: JSON.stringify({ produtoId: "novo", de: "eu" }),
    });
  });
  it("só 3 fotos", async () => {
    render(
      <ProdutoNovo produtos={[]} aoCriar={vi.fn()} aoCancelar={vi.fn()} />,
    );
    const fs = [1, 2, 3, 4].map(
      (i) => new File([String(i)], `${i}.jpg`, { type: "image/jpeg" }),
    );
    await userEvent.upload(screen.getByLabelText("Fotos (opcional)"), fs);
    expect(screen.getAllByRole("button", { name: /^Tirar / })).toHaveLength(3);
    expect(screen.getByText("Até 3 fotos.")).toBeInTheDocument();
  });
  it("11: foto que não subiu é contada e vai junto em aoCriar", async () => {
    let n = 0;
    const f = vi.fn(async (url: string, _init?: RequestInit) =>
      url === "/api/produtos/novo" ? resp(200, { id: "novo" }) : url === "/api/produtos/fotos" ? (++n === 1 ? resp(500, {}) : resp(200, { id: "f" })) : resp(202, { estado: "ok" }),
    );
    vi.stubGlobal("fetch", f);
    const aoCriar = vi.fn();
    render(<ProdutoNovo produtos={[]} aoCriar={aoCriar} aoCancelar={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Nome do produto"), "Calça pantalona");
    await userEvent.click(screen.getByRole("button", { name: "Produto antigo" }));
    await userEvent.upload(screen.getByLabelText("Fotos (opcional)"), [new File(["a"], "a.jpg", { type: "image/jpeg" }), new File(["b"], "b.jpg", { type: "image/jpeg" })]);
    await userEvent.click(screen.getByRole("button", { name: "Criar manualmente" }));
    await vi.waitFor(() => expect(aoCriar).toHaveBeenCalledWith({ id: "novo", nome: "Calça pantalona", fotosFalharam: 1 }));
  });
  it("dois toques criam um produto só; se a criação deu certo e o resto falhou, tentar de novo não cria outro", async () => {
    let soltar!: () => void;
    const espera = new Promise<void>((r) => (soltar = r));
    const f = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url === "/api/produtos/novo") {
        await espera;
        return resp(200, { id: "novo" });
      }
      return resp(500, {});
    });
    vi.stubGlobal("fetch", f);
    const aoCriar = vi.fn();
    render(
      <ProdutoNovo produtos={[]} aoCriar={aoCriar} aoCancelar={vi.fn()} />,
    );
    await userEvent.type(
      screen.getByLabelText("Nome do produto"),
      "Calça pantalona",
    );
    await userEvent.click(screen.getByRole("button", { name: "Produto antigo" }));
    const botao = screen.getByRole("button", {
      name: "Criar manualmente",
    });
    await userEvent.click(botao);
    expect(botao).toBeDisabled();
    await userEvent.click(botao);
    soltar();
    await vi.waitFor(() => expect(aoCriar).toHaveBeenCalledTimes(1));
    expect(chamadas(f).filter((u) => u === "/api/produtos/novo")).toHaveLength(
      1,
    );
  });
});

describe("situação da amostra ao criar (16)", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("produto novo pede a situação da amostra", async () => {
    render(<ProdutoNovo produtos={[]} aoCriar={vi.fn()} aoCancelar={vi.fn()} />);
    const grupo = screen.getByRole("group", { name: "Amostra do produto" });
    for (const n of ["Recebi", "Ainda não recebi", "Produto antigo"]) expect(within(grupo).getByRole("button", { name: n })).toBeInTheDocument();
    expect(screen.queryByLabelText("Recebi em")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Nome do produto"), "Conjunto academia");
    expect(screen.getByRole("button", { name: "Pedir para o seu Staffy criar" })).toBeDisabled();
    await userEvent.click(within(grupo).getByRole("button", { name: "Recebi" }));
    expect(screen.getByLabelText("Recebi em")).toHaveValue(hojeLocal());
    expect(screen.getByRole("button", { name: "Pedir para o seu Staffy criar" })).toBeEnabled();
  });
  it("criar com Recebi manda controle prazo e a data", async () => {
    const f = rotas();
    vi.stubGlobal("fetch", f);
    render(<ProdutoNovo produtos={[]} aoCriar={vi.fn()} aoCancelar={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Nome do produto"), "Conjunto academia");
    await userEvent.click(screen.getByRole("button", { name: "Recebi" }));
    const data = screen.getByLabelText("Recebi em");
    await userEvent.clear(data);
    await userEvent.type(data, "2026-12-01");
    await userEvent.click(screen.getByRole("button", { name: "Criar manualmente" }));
    const corpo = JSON.parse(f.mock.calls.find((c) => c[0] === "/api/produtos/novo")![1]!.body as string);
    expect(corpo.amostra).toEqual({ controle: "prazo", recebidoEm: "2026-12-01" });
  });
  it("ainda não recebi vai sem data", async () => {
    const f = rotas();
    vi.stubGlobal("fetch", f);
    render(<ProdutoNovo produtos={[]} aoCriar={vi.fn()} aoCancelar={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Nome do produto"), "Conjunto academia");
    await userEvent.click(screen.getByRole("button", { name: "Ainda não recebi" }));
    await userEvent.click(screen.getByRole("button", { name: "Criar manualmente" }));
    const corpo = JSON.parse(f.mock.calls.find((c) => c[0] === "/api/produtos/novo")![1]!.body as string);
    expect(corpo.amostra).toEqual({ controle: "aguardando" });
  });
});

describe("parecidos (17)", () => {
  it("produto novo: sem parecido pelo nome, a pergunta não aparece", async () => {
    render(<ProdutoNovo produtos={[{ id: Q, nome: "Blusa canelada" }, { id: "x", nome: "Doce de leite" }]} aoCriar={vi.fn()} aoCancelar={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Nome do produto"), "Conjunto academia");
    expect(screen.queryByText("Parecido com algum que você já gravou?")).toBeNull();
    await userEvent.clear(screen.getByLabelText("Nome do produto"));
    await userEvent.type(screen.getByLabelText("Nome do produto"), "Blusa de alça");
    expect(screen.getByText("Parecido com algum que você já gravou?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Blusa canelada/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Doce de leite/ })).toBeNull();
  });
});
