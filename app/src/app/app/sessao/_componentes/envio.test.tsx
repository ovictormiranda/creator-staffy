import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { curadoriaExemplo, roteiroExemplo } from "@/lib/preparacao/__dourado__/fixtures";
import { novaSessao } from "@/lib/preparacao/sessao";
import type { Sessao } from "@/lib/preparacao/tipos";

const enviar = vi.fn();
vi.mock("@/lib/upload/enviador", () => ({ enviarArquivo: (...a: unknown[]) => enviar(...a), MENSAGEM_FALHA: "Não deu para enviar. Confira a internet e tente de novo." }));

import { envios } from "@/lib/preparacao/envios";
import { Preparacao } from "./Preparacao";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));

const S = "44444444-4444-4444-8444-444444444444";
const ctx = { roteiro: roteiroExemplo(), curadoria: curadoriaExemplo() };
const sessao = (extra: Partial<Sessao> = {}): Sessao =>
  ({ ...novaSessao(roteiroExemplo(), 1), id: S, tipo: "normal", produto_id: "p", cen: 2, modo: "mesmo", status: "bruto", rec_ini: 1000, rec_fim: 61_000, ...extra }) as Sessao;
const montar = (s: Sessao, podeEditar = true) => render(<Preparacao inicial={{ sessao: s, updatedAt: "v0" }} ctx={ctx} produto={{ nome: "Blusa", fotoUrl: null, curadoria: false }} podeEditar={podeEditar} />);
const resp = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status });
const arquivo = (nome: string, tamanho: number) => new File([new Uint8Array(tamanho)], nome, { type: "video/quicktime" });

let brutos: { id: string; nome: string; tamanho: number; status: string; ordem: number; duracaoS?: number | null }[];
let respostaMandar: Response;
const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
  if (url === "/api/sessao/brutos") return resp(200, { brutos });
  if (url === "/api/sessao/mandar") return respostaMandar;
  if (url === "/api/sessao/ler") return resp(200, { sessao: { id: S, status: "gravado", config: { cen: 2, modo: "mesmo" }, roteiro: {}, tempos: { rec_ini: 1000, rec_fim: 61_000 }, updated_at: "v2" } });
  return resp(200, { updated_at: "v1" });
});

beforeEach(() => {
  brutos = [];
  respostaMandar = resp(200, { jobId: "j1" });
  fetchMock.mockClear();
  enviar.mockReset();
  envios.limpar();
  vi.stubGlobal("fetch", fetchMock);
});

describe("enviar o bruto", () => {
  it("mostra a dica da Fototeca e envia dois arquivos, um depois do outro", async () => {
    const ordem: string[] = [];
    enviar.mockImplementation(async (f: File, o: { ordem: number; aoProgredir?(a: number, b: number): void }) => {
      ordem.push(`${f.name}#${o.ordem}`);
      o.aoProgredir?.(f.size / 2, f.size);
      brutos = [...brutos, { id: f.name, nome: f.name, tamanho: f.size, status: "enviado", ordem: o.ordem }];
      return { brutoId: f.name };
    });
    montar(sessao());
    expect(screen.getByRole("heading", { name: "Envie o bruto" })).toBeInTheDocument();
    expect(screen.getByText(/Escolha o vídeo pelo app Arquivos/)).toBeInTheDocument();
    await userEvent.upload(screen.getByLabelText("Escolher no app Arquivos"), [arquivo("A.MOV", 10), arquivo("B.MOV", 20)]);
    await vi.waitFor(() => expect(ordem).toEqual(["A.MOV#1", "B.MOV#2"]));
    expect(await screen.findAllByText("Enviado")).toHaveLength(2);
  });

  it("arquivo pela metade vindo do servidor: avisa e continua ao escolher o mesmo", async () => {
    brutos = [{ id: "b1", nome: "IMG_9.MOV", tamanho: 30, status: "enviando", ordem: 1 }];
    enviar.mockImplementation(async (f: File, o: { ordem: number }) => {
      brutos = [{ id: "b1", nome: f.name, tamanho: f.size, status: "enviado", ordem: o.ordem }];
      return { brutoId: "b1" };
    });
    montar(sessao());
    expect(await screen.findByText("Pela metade: escolha o mesmo arquivo para continuar.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mandar para edição" })).toBeDisabled();
    await userEvent.upload(screen.getByLabelText("Escolher no app Arquivos"), [arquivo("IMG_9.MOV", 30)]);
    await vi.waitFor(() => expect(enviar).toHaveBeenCalledWith(expect.objectContaining({ name: "IMG_9.MOV" }), expect.objectContaining({ ordem: 1, sessaoId: S })));
    expect(await screen.findByText("Enviado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mandar para edição" })).toBeEnabled();
  });

  it("mandar para edição mostra Mandado para edição", async () => {
    brutos = [{ id: "b1", nome: "A.MOV", tamanho: 10, status: "enviado", ordem: 1 }];
    montar(sessao());
    const mandar = await screen.findByRole("button", { name: "Mandar para edição" });
    await vi.waitFor(() => expect(mandar).toBeEnabled());
    expect(screen.getByText("Montagem: mesmo cenário")).toBeInTheDocument();
    await userEvent.click(mandar);
    expect(await screen.findByRole("heading", { name: "Mandado para edição" })).toBeInTheDocument();
    expect(screen.getByText("Os vídeos aparecem aqui quando ficarem prontos, e você recebe um aviso no iPhone.")).toBeInTheDocument();
  });

  it("escolhe o nível da edição vendo o tempo de cada um (08c)", async () => {
    brutos = [{ id: "b1", nome: "A.MOV", tamanho: 10, status: "enviado", ordem: 1, duracaoS: 457 }];
    montar(sessao());
    const grupo = await screen.findByRole("radiogroup", { name: "Nível da edição" });
    const pro = within(grupo).getByRole("radio", { name: "Edição PRO" });
    expect(pro).toBeChecked();
    expect(await within(grupo).findByText("Pronta em ~17 min")).toBeInTheDocument();
    expect(within(grupo).getByText("Pronta em ~1 h")).toBeInTheDocument();
    expect(within(grupo).getByText("A IA edita trecho a trecho, como um editor, e confere cada vídeo.")).toBeInTheDocument();
    await userEvent.click(within(grupo).getByRole("radio", { name: "Edição PRO MAX" }));
    const mandar = screen.getByRole("button", { name: "Mandar para edição" });
    await vi.waitFor(() => expect(mandar).toBeEnabled());
    await userEvent.click(mandar);
    const chamada = fetchMock.mock.calls.find((c) => c[0] === "/api/sessao/mandar");
    expect(JSON.parse(String(chamada?.[1]?.body))).toEqual({ id: S, nivel: "pro_max" });
  });

  it("avulso não mostra a escolha do nível", async () => {
    brutos = [{ id: "b1", nome: "A.MOV", tamanho: 10, status: "enviado", ordem: 1 }];
    montar(sessao({ tipo: "avulso", pedido: { o_que: { cortes: true, audio: false, textos: false, curto: false }, obs: "" } } as Partial<Sessao>));
    await screen.findByRole("button", { name: "Mandar para edição" });
    expect(screen.queryByRole("radiogroup", { name: "Nível da edição" })).toBeNull();
  });

  it("servidor recusa (sem bruto pronto) → mensagem", async () => {
    brutos = [{ id: "b1", nome: "A.MOV", tamanho: 10, status: "enviado", ordem: 1 }];
    respostaMandar = resp(409, { erro: "sem_bruto" });
    montar(sessao());
    const mandar = await screen.findByRole("button", { name: "Mandar para edição" });
    await vi.waitFor(() => expect(mandar).toBeEnabled());
    await userEvent.click(mandar);
    expect(await screen.findByText("Termine de enviar os arquivos antes de mandar.")).toBeInTheDocument();
  });

  it("pede para a tela não apagar durante o envio e solta no fim", async () => {
    const soltar = vi.fn(async () => {});
    const pedir = vi.fn(async () => ({ release: soltar }));
    Object.defineProperty(navigator, "wakeLock", { value: { request: pedir }, configurable: true });
    let terminar: () => void = () => {};
    enviar.mockImplementation(() => new Promise((r) => (terminar = () => r({ brutoId: "x" }))));
    montar(sessao());
    await userEvent.upload(screen.getByLabelText("Escolher no app Arquivos"), [arquivo("A.MOV", 10)]);
    await vi.waitFor(() => expect(pedir).toHaveBeenCalledWith("screen"));
    expect(screen.getByText("Deixe o app aberto até terminar.")).toBeInTheDocument();
    await act(async () => terminar());
    await vi.waitFor(() => expect(soltar).toHaveBeenCalled());
  });

  it("sair da tela no meio do envio e voltar mostra o andamento, sem começar outro envio", async () => {
    enviar.mockImplementation((_f: File, o: { aoProgredir?(a: number, b: number): void }) => {
      o.aoProgredir?.(4, 10);
      return new Promise(() => {});
    });
    const { unmount } = montar(sessao());
    await userEvent.upload(screen.getByLabelText("Escolher no app Arquivos"), [arquivo("A.MOV", 10)]);
    expect(await screen.findByText(/Enviando 40%/)).toBeInTheDocument();
    unmount();
    montar(sessao());
    expect(await screen.findByText(/Enviando 40%/)).toBeInTheDocument();
    await userEvent.upload(screen.getByLabelText("Escolher no app Arquivos"), [arquivo("A.MOV", 10)]);
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it("mentora não escolhe nem manda", async () => {
    brutos = [{ id: "b1", nome: "A.MOV", tamanho: 10, status: "enviado", ordem: 1 }];
    montar(sessao(), false);
    expect(await screen.findByText("A.MOV")).toBeInTheDocument();
    expect(screen.queryByLabelText("Escolher no app Arquivos")).toBeNull();
    expect(screen.queryByRole("button", { name: "Mandar para edição" })).toBeNull();
  });

  it("Ops, ainda estou gravando volta ao roteiro", async () => {
    montar(sessao());
    await userEvent.click(screen.getByRole("button", { name: "Ops, ainda estou gravando" }));
    expect(screen.getByRole("button", { name: "Terminei de gravar" })).toBeInTheDocument();
  });
});

describe("mandado para edição", () => {
  it("mostra o resumo e deixa adicionar outro arquivo", async () => {
    brutos = [{ id: "b1", nome: "A.MOV", tamanho: 2 * 1024 ** 3, status: "enviado", ordem: 1 }];
    montar(sessao({ status: "gravado" }));
    expect(screen.getByRole("heading", { name: "Mandado para edição" })).toBeInTheDocument();
    expect(await screen.findByText(/1 arquivo · 2,0 GB · gravação 1:00/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Adicionar outro arquivo" }));
    expect(within(screen.getByRole("main")).getByLabelText("Escolher no app Arquivos")).toBeInTheDocument();
  });
});
