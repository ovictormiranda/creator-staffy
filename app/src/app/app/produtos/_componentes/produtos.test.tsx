import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { situacaoAmostra } from "@/lib/produtos/amostras";
import type { ProdutoDaLista } from "@/lib/produtos/lista";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/app/produtos",
}));
import { ProdutosCliente } from "./ProdutosCliente";

const item = (x: Partial<ProdutoDaLista>): ProdutoDaLista => ({
  id: "p",
  nome: "P",
  nicho: "Moda",
  fotoUrl: null,
  etapa: "para_gravar",
  selo: "Para gravar",
  resumo: "curadoria pronta",
  criadoEm: "2026-12-01T00:00:00Z",
  ...x,
});
const produtos = [
  item({
    id: "a",
    nome: "Regata Poliamida",
    etapa: "para_revisar",
    selo: "Para revisar · 30",
    fotoUrl: "/api/media/capa/v1",
  }),
  item({
    id: "b",
    nome: "Devocional Mulheres",
    nicho: "Livros",
    etapa: "em_edicao",
    selo: "Em edição",
  }),
  item({
    id: "c",
    nome: "Sérum vitamina C",
    nicho: "Beleza",
    etapa: "sem_curadoria",
    selo: "Sem curadoria",
    resumo: "tenho o produto",
  }),
];

describe("aba Produtos", () => {
  beforeEach(() => localStorage.clear());
  it("lista os produtos com selo e leva à página de cada um; + Novo", () => {
    render(<ProdutosCliente produtos={produtos} podeEditar />);
    expect(
      screen.getByRole("heading", { name: "Produtos" }),
    ).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Regata Poliamida/ });
    expect(link).toHaveAttribute("href", "/app/produtos/a");
    expect(within(link).getByText("Para revisar · 30")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "+ Novo" })).toHaveAttribute(
      "href",
      "/app/produtos/novo",
    );
  });
  it("mentora não vê + Novo", () => {
    render(<ProdutosCliente produtos={produtos} podeEditar={false} />);
    expect(screen.queryByRole("link", { name: "+ Novo" })).toBeNull();
  });
  it("busca por nome sem acento e filtra por etapa com contagem", async () => {
    render(<ProdutosCliente produtos={produtos} podeEditar />);
    await userEvent.type(
      screen.getByRole("searchbox", { name: "Buscar produto…" }),
      "serum",
    );
    expect(
      screen.getAllByRole("link", { name: /Sérum|Regata|Devocional/ }),
    ).toHaveLength(1);
    await userEvent.clear(
      screen.getByRole("searchbox", { name: "Buscar produto…" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Em edição · 1" }),
    );
    expect(
      screen.getByRole("link", { name: /Devocional/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Regata/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Todos · 3" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
  it("alterna lista e grade e lembra a escolha", async () => {
    const { unmount } = render(
      <ProdutosCliente produtos={produtos} podeEditar />,
    );
    expect(screen.getByTestId("produtos-itens")).toHaveClass("produtos-lista");
    await userEvent.click(screen.getByRole("button", { name: "Ver em grade" }));
    expect(screen.getByTestId("produtos-itens")).toHaveClass("produtos-grade");
    expect(localStorage.getItem("cs-produtos-vista")).toBe("grade");
    unmount();
    render(<ProdutosCliente produtos={produtos} podeEditar />);
    expect(
      await screen.findByRole("button", { name: "Ver em lista" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("produtos-itens")).toHaveClass("produtos-grade");
  });
  it("sem produtos mostra o convite", () => {
    render(<ProdutosCliente produtos={[]} podeEditar />);
    expect(screen.getByText(/Nenhum produto ainda/)).toBeInTheDocument();
  });
});

describe("11: produto novo com foto que não subiu", () => {
  it("vai para a página do produto avisando quantas faltaram", async () => {
    const push = vi.fn();
    const { NovoProduto } = await import("./NovoProduto");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url === "/api/produtos/fotos" ? new Response("{}", { status: 500 }) : new Response(JSON.stringify({ id: "p9" }), { status: 200 }))));
    render(<NovoProduto produtos={[]} ir={push} />);
    await userEvent.type(screen.getByLabelText("Nome do produto"), "Calça pantalona");
    await userEvent.click(screen.getByRole("button", { name: "Produto antigo" }));
    await userEvent.upload(screen.getByLabelText("Fotos (opcional)"), new File(["a"], "a.jpg", { type: "image/jpeg" }));
    await userEvent.click(screen.getByRole("button", { name: "Criar e fazer a curadoria eu mesma" }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/app/produtos/p9?fotos_falharam=1"));
    vi.unstubAllGlobals();
  });
});

describe("página de produto novo", () => {
  it("depois de criar vai para a página do produto; cancelar volta para Produtos", async () => {
    const push = vi.fn();
    const { NovoProduto } = await import("./NovoProduto");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ id: "novo" }), { status: 200 }),
      ),
    );
    render(<NovoProduto produtos={[]} ir={push} />);
    await userEvent.type(
      screen.getByLabelText("Nome do produto"),
      "Calça pantalona",
    );
    await userEvent.click(screen.getByRole("button", { name: "Produto antigo" }));
    await userEvent.click(
      screen.getByRole("button", {
        name: "Criar e fazer a curadoria eu mesma",
      }),
    );
    await vi.waitFor(() =>
      expect(push).toHaveBeenCalledWith("/app/produtos/novo"),
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(push).toHaveBeenLastCalledWith("/app/produtos");
    vi.unstubAllGlobals();
  });
});

describe("filtro Amostras (16)", () => {
  it("filtro Amostras ordena vencido, contando, aguardando, cumprido, antigo", async () => {
    const hoje = "2026-12-18";
    const base = { produtoId: "x", controle: "prazo" as const, prazoDias: 14 };
    const xs = [
      item({ id: "1", nome: "Antigo", amostra: situacaoAmostra(null, [], hoje) }),
      item({ id: "2", nome: "Cumprido", amostra: situacaoAmostra({ ...base, recebidoEm: "2026-12-06" }, [{ id: "e", tipo: "video", feitoEm: "2026-12-09", origem: "app" }], hoje) }),
      item({ id: "3", nome: "Contando", amostra: situacaoAmostra({ ...base, recebidoEm: "2026-12-06" }, [], hoje) }),
      item({ id: "4", nome: "Aguardando", amostra: situacaoAmostra({ ...base, controle: "aguardando", recebidoEm: null }, [], hoje) }),
      item({ id: "5", nome: "Vencido", amostra: situacaoAmostra({ ...base, recebidoEm: "2026-12-01" }, [], hoje) }),
    ];
    render(<ProdutosCliente produtos={xs} podeEditar />);
    await userEvent.click(screen.getByRole("button", { name: "Amostras · 2" }));
    const nomes = within(screen.getByTestId("produtos-itens")).getAllByRole("link").map((l) => l.querySelector("b")!.textContent);
    expect(nomes).toEqual(["Vencido", "Contando", "Aguardando", "Cumprido", "Antigo"]);
    expect(screen.getByText("faltam 2 dias · 20/12")).toBeInTheDocument();
    expect(screen.getByText("venceu há 3 dias")).toBeInTheDocument();
  });
});
