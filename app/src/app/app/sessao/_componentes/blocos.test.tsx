import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { curadoriaExemplo, roteiroExemplo } from "@/lib/preparacao/__dourado__/fixtures";
import { novaSessao } from "@/lib/preparacao/sessao";
import type { Sessao } from "@/lib/preparacao/tipos";
import { Preparacao } from "./Preparacao";

const S = "44444444-4444-4444-8444-444444444444";
const ctx = { roteiro: roteiroExemplo(), curadoria: curadoriaExemplo() };
const sessao = (): Sessao => ({ ...novaSessao(roteiroExemplo(), Date.now()), id: S, tipo: "normal", produto_id: "66666666-6666-4666-8666-666666666666" }) as Sessao;
const montar = (podeEditar = true) =>
  render(<Preparacao inicial={{ sessao: sessao(), updatedAt: "v0" }} ctx={ctx} produto={{ nome: "Blusa", fotoUrl: null, curadoria: false }} podeEditar={podeEditar} />);
const resp = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status });
let iaResposta: Response;
const fetchMock = vi.fn(async (url: string) => (String(url).startsWith("/api/ia/") ? iaResposta : String(url) === "/api/sessao/criar" ? resp(200, { id: "u1" }) : resp(200, { updated_at: "v1" })));

beforeEach(() => {
  fetchMock.mockClear();
  iaResposta = resp(200, { item: { tipo: "Curiosidade", texto: "Gancho da IA", headline: "h", acao: "a", origem: "ia" } });
  vi.stubGlobal("fetch", fetchMock);
});

async function abrir(nome: RegExp) {
  const u = userEvent.setup();
  await u.click(screen.getByRole("button", { name: nome }));
  return u;
}
const item = (rotulo: string) => screen.getByRole("article", { name: rotulo });

describe("bloco Ganchos", () => {
  it("Trocar puxa o próximo do banco; Voltar volta", async () => {
    montar();
    const u = await abrir(/^Ganchos/);
    await u.click(within(item("G1")).getByRole("button", { name: "Outra versão" }));
    expect(within(item("G1")).getByText("Gancho 16")).toBeInTheDocument();
    expect(within(item("G1")).getByText("versão 2 de 2")).toBeInTheDocument();
    await u.click(within(item("G1")).getByRole("button", { name: "Anterior" }));
    expect(within(item("G1")).getByText("Gancho 1")).toBeInTheDocument();
  });

  it("Editar salva e marca Editado", async () => {
    montar();
    const u = await abrir(/^Ganchos/);
    await u.click(within(item("G2")).getByRole("button", { name: "Editar" }));
    const fala = within(item("G2")).getByLabelText("Fala");
    await u.clear(fala);
    await u.type(fala, "Meu jeito de falar");
    await u.click(within(item("G2")).getByRole("button", { name: "Salvar" }));
    expect(within(item("G2")).getByText("Meu jeito de falar")).toBeInTheDocument();
    expect(within(item("G2")).getByText("Editado")).toBeInTheDocument();
  });

  it("Reescrever com o Staffy aplica o gancho; com o limite mostra a mensagem e não muda", async () => {
    montar();
    const u = await abrir(/^Ganchos/);
    await u.click(within(item("G3")).getByRole("button", { name: "Reescrever com o Staffy" }));
    expect(await within(item("G3")).findByText("Gancho da IA")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/ia/gancho", expect.objectContaining({ body: JSON.stringify({ sessaoId: S }) }));
    iaResposta = resp(429, { erro: "limite" });
    await u.click(within(item("G4")).getByRole("button", { name: "Reescrever com o Staffy" }));
    expect(await screen.findByText("Você usou as 30 sugestões desta hora. Tente de novo em alguns minutos.")).toBeInTheDocument();
    expect(within(item("G4")).getByText("Gancho 4")).toBeInTheDocument();
  });

  it("um por vez: Próximo avança e Pular o resto volta à lista", async () => {
    montar();
    const u = await abrir(/^Ganchos/);
    await u.click(screen.getByRole("button", { name: "Um por vez" }));
    expect(screen.getByText("G1 de 15")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Próximo" }));
    expect(screen.getByText("G2 de 15")).toBeInTheDocument();
    expect(screen.getByText("Gancho 2")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Pular o resto" }));
    expect(item("G15")).toBeInTheDocument();
  });

  it("um por vez no G13 e o plano cai para 20 vídeos: mostra o último que sobrou", async () => {
    montar();
    const u = await abrir(/^Ganchos/);
    await u.click(screen.getByRole("button", { name: "Um por vez" }));
    for (let i = 0; i < 12; i++) await u.click(screen.getByRole("button", { name: "Próximo" }));
    expect(screen.getByText("G13 de 15")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Mudar o plano" }));
    const quadro = await screen.findByRole("dialog", { name: "Mudar o plano" });
    await u.click(within(within(quadro).getByRole("group", { name: "Quantidade de vídeos" })).getByRole("button", { name: "20" }));
    expect(screen.getByText("G10 de 10")).toBeInTheDocument();
  });

  it("mentora vê os ganchos sem botões", async () => {
    montar(false);
    await abrir(/^Ganchos/);
    expect(within(item("G1")).queryByRole("button", { name: "Outra versão" })).toBeNull();
  });
});

describe("bloco Módulos", () => {
  it("desmarcar mostra a contagem; tamanhos não desmarca", async () => {
    montar();
    const u = await abrir(/^Módulos/);
    expect(screen.getByText(/7 prontos · mínimo 4/)).toBeInTheDocument();
    for (const n of ["Módulo 1", "Módulo 2", "Módulo 3", "Módulo 4"]) await u.click(screen.getByRole("button", { name: `Usar ${n}` }));
    expect(screen.getByText(/3 prontos · mínimo 4/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Usar Tamanhos/ })).toBeDisabled();
  });
  it("escrever um módulo e adicionar com IA", async () => {
    montar();
    const u = await abrir(/^Módulos/);
    await u.click(screen.getByRole("button", { name: "Escrever um módulo" }));
    await u.type(screen.getByLabelText("Novo módulo"), 'Bolso: "tem bolso fundo"');
    await u.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(screen.getByText('Bolso: "tem bolso fundo"')).toBeInTheDocument();
    iaResposta = resp(200, { item: { texto: 'Gola: "a gola não deforma"', origem: "ia" } });
    await u.click(screen.getByRole("button", { name: "Adicionar com o Staffy" }));
    expect(await screen.findByText('Gola: "a gola não deforma"')).toBeInTheDocument();
    expect(screen.getByText(/9 prontos · mínimo 4/)).toBeInTheDocument();
  });
});

describe("Formatos extras", () => {
  it("usar como gancho extra soma 1 gancho no plano; vídeo único é programado", async () => {
    montar();
    const u = await abrir(/^Formatos extras/);
    await u.click(screen.getByRole("button", { name: "Usar como gancho extra" }));
    expect(screen.getByRole("button", { name: "✓ Gancho extra" })).toBeInTheDocument();
    expect(screen.getByText("ganchos").parentElement).toHaveTextContent("ganchos 16");
    await u.click(screen.getAllByRole("button", { name: "Programar vídeo único" })[0]);
    expect(await screen.findByText("Vídeo único programado.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/sessao/criar", expect.objectContaining({ body: expect.stringContaining('"tipo":"unico"') }));
  });
});
