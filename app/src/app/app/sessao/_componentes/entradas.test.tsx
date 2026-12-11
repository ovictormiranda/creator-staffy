import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ItemJson } from "@/lib/agenda/json";
import { paraUtc } from "@/lib/agenda/tempo";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace }), usePathname: () => "/app" }));
vi.mock("@/lib/agenda/cliente", () => ({ chamarAgenda: vi.fn(async () => ({ ok: true })) }));

import { FichaCompromisso } from "../../_componentes/FichaCompromisso";
import { Preparando } from "./Preparando";

const P = "66666666-6666-4666-8666-666666666666";
const G = "55555555-5555-4555-8555-555555555555";
const ini = paraUtc("2026-12-02", "14:00").toISOString();
const gravacao = (extra: Partial<ItemJson> = {}): ItemJson => ({
  chave: "g", dia: "2026-12-02", tipo: "gravacao", titulo: "Gravar vestido", inicio: ini, fim: paraUtc("2026-12-02", "15:00").toISOString(), diaInteiro: false,
  status: null, movida: false, visibilidade: "equipe", avisoMin: null, produtoId: P, origem: "compromisso", serieId: G, inicioOriginal: ini, recorrente: false,
  feita: false, sessaoId: null, sessaoStatus: null, rrule: null, observacao: null, serieInicio: ini, serieFim: paraUtc("2026-12-02", "15:00").toISOString(), ...extra,
});
const resp = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status });

describe("Preparar e Continuar na ficha da gravação", () => {
  const base = { produtos: [{ id: P, nome: "Vestido" }], aoFechar: vi.fn(), agora: paraUtc("2026-12-02", "09:00") };
  it("sem sessão: Preparar leva para a sessão nova com a gravação e a ocorrência", () => {
    render(<FichaCompromisso aberto item={gravacao()} {...base} />);
    const link = screen.getByRole("link", { name: "Iniciar curadoria" });
    expect(link).toHaveAttribute("href", `/app/sessao/nova?compromisso=${G}&inicio=${encodeURIComponent(ini)}&produto=${P}`);
  });
  it("com sessão: Continuar curadoria", () => {
    render(<FichaCompromisso aberto item={gravacao({ sessaoId: "S1" })} {...base} />);
    expect(screen.getByRole("link", { name: "Continuar curadoria" })).toHaveAttribute("href", "/app/sessao/S1");
  });
  it("o rótulo segue a etapa da sessão", () => {
    const { unmount } = render(<FichaCompromisso aberto item={gravacao({ sessaoId: "S1", sessaoStatus: "bruto" })} {...base} />);
    expect(screen.getByRole("link", { name: "Enviar o bruto" })).toHaveAttribute("href", "/app/sessao/S1");
    unmount();
    render(<FichaCompromisso aberto item={gravacao({ sessaoId: "S1", sessaoStatus: "gravando" })} {...base} />);
    expect(screen.getByRole("link", { name: "Continuar a gravação" })).toBeInTheDocument();
  });
  it("mentora: só vê a preparação que já existe", () => {
    render(<FichaCompromisso aberto item={gravacao()} {...base} podeEditar={false} />);
    expect(screen.queryByRole("link", { name: "Iniciar curadoria" })).toBeNull();
  });
  it("Produto novo cria e já seleciona", async () => {
    const f = vi.fn(async () => resp(200, { id: "novo" }));
    vi.stubGlobal("fetch", f);
    render(<FichaCompromisso aberto novo={{ tipo: "gravacao", dia: "2026-12-02" }} {...base} />);
    await userEvent.click(screen.getByRole("button", { name: "Produto novo" }));
    await userEvent.type(screen.getByLabelText("Nome do produto"), "Vestido midi canelado");
    await userEvent.click(screen.getByRole("button", { name: "Produto antigo" }));
    await userEvent.click(screen.getByRole("button", { name: "Beleza" }));
    await userEvent.click(screen.getByRole("button", { name: /Vestido/ }));
    await userEvent.click(screen.getByRole("button", { name: "Criar e copiar a curadoria" }));
    expect(f).toHaveBeenCalledWith("/api/produtos/novo", expect.objectContaining({ body: JSON.stringify({ nome: "Vestido midi canelado", nicho: "Beleza", parecidoId: P, amostra: { controle: "antigo" } }) }));
    expect(await screen.findByRole("combobox", { name: "Produto" })).toHaveValue("novo");
  });
});

describe("Preparando (produto sem roteiro)", () => {
  beforeEach(() => replace.mockClear());
  it("com roteiro: abre a sessão", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => resp(200, { id: "S9" })));
    render(<Preparando compromissoId={G} inicio={ini} produtoId={P} produtoNome="Vestido" />);
    expect(screen.getByText("Abrindo a curadoria de Vestido…")).toBeInTheDocument();
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/app/sessao/S9"));
  });
  it("sem roteiro: enquanto a IA monta, avisa que o Staffy está montando do zero", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        if (url === "/api/sessao/criar") return resp(409, { erro: "sem_roteiro" });
        if (url === "/api/roteiro/montar") return resp(409, { erro: String(init.body).includes("parecido") ? "sem_parecido" : "x" });
        return new Promise<Response>(() => {});
      }),
    );
    render(<Preparando compromissoId={G} inicio={ini} produtoId={P} produtoNome="Vestido" />);
    expect(await screen.findByText("Aguarde um momento enquanto o seu Staffy monta um roteiro do zero pra você.")).toBeInTheDocument();
  });
  it("revisão: a IA já está montando em segundo plano (409) → avisa que vai chegar, sem mostrar falha", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        if (url === "/api/sessao/criar") return resp(409, { erro: "sem_roteiro" });
        if (url === "/api/roteiro/montar") return resp(409, { erro: String(init.body).includes("parecido") ? "sem_parecido" : "x" });
        if (url === "/api/ia/roteiro") return resp(409, { erro: "montando" });
        return resp(500, {});
      }),
    );
    render(<Preparando compromissoId={G} inicio={ini} produtoId={P} produtoNome="Vestido" />);
    expect(await screen.findByText("Seu Staffy já está montando a curadoria de Vestido. Você recebe um aviso quando ficar pronta.")).toBeInTheDocument();
    expect(screen.queryByText("Não consegui criar com a IA agora.")).toBeNull();
  });
  it("sem roteiro e a IA falha: oferece o banco e tentar de novo; o banco monta e abre", async () => {
    const chamadas: string[] = [];
    let criar = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        chamadas.push(`${url} ${init.body}`);
        if (url === "/api/sessao/criar") return ++criar === 1 ? resp(409, { erro: "sem_roteiro" }) : resp(200, { id: "S2" });
        if (url === "/api/roteiro/montar") return String(init.body).includes("parecido") ? resp(409, { erro: "sem_parecido" }) : resp(200, { ok: true });
        if (url === "/api/ia/roteiro") return resp(502, { erro: "ia" });
        return resp(500, {});
      }),
    );
    render(<Preparando compromissoId={G} inicio={ini} produtoId={P} produtoNome="Vestido" />);
    expect(await screen.findByText("Não consegui criar com a IA agora.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Montar com o banco do nicho" }));
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/app/sessao/S2"));
    expect(chamadas.some((c) => c.startsWith("/api/roteiro/montar") && c.includes('"de":"banco"'))).toBe(true);
  });
});

import { HojeCliente } from "../../_componentes/HojeCliente";

describe("envios pendentes no Estúdio (07h: contador)", () => {
  it("o avulso esperando o vídeo conta em Falta enviar, que leva aos Brutos", () => {
    render(<HojeCliente hoje="2026-12-02" agoraIso="2026-12-02T12:00:00Z" itensHoje={[]} semana={[]} contadores={{ faltaEnviar: 1, emEdicao: 0, paraRevisar: 0, faltaPostar: 0 }} produtos={[]} podeEditar />);
    expect(screen.getByRole("link", { name: /Falta enviar/ })).toHaveAttribute("href", "/app/acervo?parte=brutos&filtro=enviar");
    expect(screen.getByText("1")).toBeInTheDocument();
  });
});

describe("ciclo novo (24): ganchos novos ou uma curadoria anterior", () => {
  const anteriores = [{ id: "99999999-9999-4999-8999-999999999991", dia: "2026-11-20" }, { id: "99999999-9999-4999-8999-999999999992", dia: "2026-11-02" }];
  it("pergunta antes de abrir; ganchos novos chama a IA com novo e abre", async () => {
    const chamadas: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push(`${url} ${init?.body ?? ""}`);
      return url === "/api/sessao/criar" ? resp(200, { id: "S9" }) : resp(200, { ok: true });
    }));
    render(<Preparando compromissoId={null} inicio={null} produtoId={P} produtoNome="Blusa morcego" anteriores={anteriores} />);
    expect(screen.getByText("Como vai ser a curadoria desta gravação?")).toBeInTheDocument();
    expect(chamadas).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Pedir ganchos novos ao Staffy" }));
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/app/sessao/S9"));
    expect(chamadas[0]).toBe(`/api/ia/roteiro ${JSON.stringify({ produtoId: P, novo: true })}`);
  });
  it("28: ganchos novos no formato escolhido (roupa com cores)", async () => {
    const chamadas: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push(`${url} ${init?.body ?? ""}`);
      return url === "/api/sessao/criar" ? resp(200, { id: "S9" }) : resp(200, { ok: true });
    }));
    render(<Preparando compromissoId={null} inicio={null} produtoId={P} produtoNome="Blusa morcego" anteriores={anteriores} nicho="Moda" cores={["preto", "verde"]} />);
    // 30: no ciclo novo os botões vêm antes do formato
    const botoes = screen.getAllByRole("button").map((b) => b.textContent);
    expect(botoes.indexOf("Pedir ganchos novos ao Staffy")).toBeLessThan(botoes.indexOf("Trocar formato"));
    await userEvent.click(screen.getByRole("button", { name: "Trocar formato" }));
    await userEvent.click(screen.getByRole("radio", { name: /1 peça 3 ocasiões/ }));
    await userEvent.click(screen.getByRole("radio", { name: /Não falar/ }));
    await userEvent.click(screen.getByRole("button", { name: "Pedir ganchos novos ao Staffy" }));
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/app/sessao/S9"));
    expect(chamadas[0]).toBe(`/api/ia/roteiro ${JSON.stringify({ produtoId: P, novo: true, formato: "tres_ocasioes", coresModo: "nao" })}`);
  });
  it("usar uma curadoria anterior copia aquela e abre", async () => {
    const chamadas: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push(`${url} ${init?.body ?? ""}`);
      return url === "/api/sessao/criar" ? resp(200, { id: "S8" }) : resp(200, { ok: true });
    }));
    render(<Preparando compromissoId={null} inicio={null} produtoId={P} produtoNome="Blusa morcego" anteriores={anteriores} />);
    await userEvent.click(screen.getByRole("button", { name: "Usar a curadoria de 20/11" }));
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/app/sessao/S8"));
    expect(chamadas[0]).toBe(`/api/roteiro/montar ${JSON.stringify({ produtoId: P, de: "anterior", roteiroId: anteriores[0].id })}`);
  });
});
