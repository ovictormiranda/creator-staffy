import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErroApi } from "@/lib/upload/enviador";
import { criarGerenciador, MSG_JA_EDITADA, type DepsEnvios } from "./envios";

const S = "s1";
const arq = (nome: string, tamanho: number) =>
  new File([new Uint8Array(tamanho)], nome, { lastModified: 7 });
const tick = () => new Promise((r) => setTimeout(r, 0));

function montar(over: Partial<DepsEnvios> = {}) {
  const guardado = new Map<string, string>();
  const deps: DepsEnvios = {
    enviar: vi.fn(async () => ({ brutoId: "novo" })),
    listar: vi.fn(async () => []),
    tirar: vi.fn(async () => {}),
    guardado: {
      getItem: (k) => guardado.get(k) ?? null,
      setItem: (k, v) => void guardado.set(k, v),
      removeItem: (k) => void guardado.delete(k),
    },
    travarTela: vi.fn(async () => ({ release: vi.fn(async () => {}) })),
    ...over,
  };
  return { g: criarGerenciador(deps), deps, guardado };
}

describe("gerenciador de envios", () => {
  beforeEach(() => vi.useRealTimers());
  afterEach(() => vi.restoreAllMocks());

  it("escolher de novo um arquivo que já está subindo não abre um segundo envio", async () => {
    let soltar: () => void = () => {};
    const { g, deps } = montar({
      enviar: vi.fn(
        () =>
          new Promise<{ brutoId: string }>(
            (r) => (soltar = () => r({ brutoId: "b" })),
          ),
      ),
    });
    g.adicionar(S, [arq("A.MOV", 10)]);
    await tick();
    g.adicionar(S, [arq("A.MOV", 10)]);
    await tick();
    expect(deps.enviar).toHaveBeenCalledTimes(1);
    expect(g.lista(S)).toEqual([
      expect.objectContaining({ nome: "A.MOV", estado: "enviando" }),
    ]);
    soltar();
    await tick();
    await tick();
    expect(g.lista(S)).toEqual([]);
  });

  it("tirar da lista um arquivo que falhou cancela o envio dele no servidor", async () => {
    const { g, deps, guardado } = montar({
      enviar: vi.fn(async () => Promise.reject(new Error("rede"))),
    });
    const a = arq("A.MOV", 10);
    guardado.set(`cs-envio:${S}:A.MOV:10:7`, "bruto-pela-metade");
    g.adicionar(S, [a]);
    await vi.waitFor(() => expect(g.lista(S)[0]?.estado).toBe("falhou"));
    await g.remover(S, g.lista(S)[0].chave);
    expect(deps.tirar).toHaveBeenCalledWith("bruto-pela-metade");
    expect(g.lista(S)).toEqual([]);
  });

  it("depois de enviar, outro envio pela metade do mesmo arquivo (de um registro perdido) é cancelado", async () => {
    const { g, deps } = montar({
      enviar: vi.fn(async () => ({ brutoId: "b-novo" })),
      listar: vi.fn(async () => [
        {
          id: "b-velho",
          nome: "A.MOV",
          tamanho: 10,
          status: "enviando" as const,
          ordem: 1,
        },
        {
          id: "b-novo",
          nome: "A.MOV",
          tamanho: 10,
          status: "enviado" as const,
          ordem: 2,
        },
        {
          id: "b-outro",
          nome: "B.MOV",
          tamanho: 5,
          status: "enviando" as const,
          ordem: 3,
        },
      ]),
    });
    g.adicionar(S, [arq("A.MOV", 10)]);
    await vi.waitFor(() => expect(deps.tirar).toHaveBeenCalledWith("b-velho"));
    expect(deps.tirar).not.toHaveBeenCalledWith("b-outro");
  });

  it("usa a ordem do bruto pela metade do servidor ao continuar; senão a próxima", async () => {
    const { g, deps } = montar({
      listar: vi.fn(async () => [
        {
          id: "x",
          nome: "A.MOV",
          tamanho: 10,
          status: "enviando" as const,
          ordem: 4,
        },
      ]),
    });
    g.adicionar(S, [arq("A.MOV", 10), arq("B.MOV", 5)]);
    await vi.waitFor(() => expect(deps.enviar).toHaveBeenCalledTimes(2));
    expect(
      (deps.enviar as ReturnType<typeof vi.fn>).mock.calls.map(
        (c) => c[1].ordem,
      ),
    ).toEqual([4, 5]);
  });

  it("sessão já editada (409 etapa) mostra a mensagem certa", async () => {
    const { g } = montar({
      enviar: vi.fn(async () => Promise.reject(new ErroApi(409, "etapa"))),
    });
    g.adicionar(S, [arq("A.MOV", 10)]);
    await vi.waitFor(() => expect(g.lista(S)[0]?.erro).toBe(MSG_JA_EDITADA));
  });

  it("arquivo escolhido enquanto a tela é liberada ainda sobe; a tela é liberada no fim", async () => {
    const release = vi.fn(async () => {});
    let liberar: () => void = () => {};
    const { g, deps } = montar({
      travarTela: vi.fn(async () => ({
        release: () => (release(), new Promise<void>((r) => (liberar = r))),
      })),
    });
    g.adicionar(S, [arq("A.MOV", 10)]);
    await vi.waitFor(() => expect(release).toHaveBeenCalledTimes(1));
    g.adicionar(S, [arq("B.MOV", 5)]);
    liberar();
    await vi.waitFor(() => expect(deps.enviar).toHaveBeenCalledTimes(2));
  });

  it("avisa quem está ouvindo e a lista fica igual (mesma referência) quando nada muda", async () => {
    const { g } = montar();
    const ouvinte = vi.fn();
    const sair = g.assinar(ouvinte);
    const antes = g.lista(S);
    expect(g.lista(S)).toBe(antes);
    g.adicionar(S, [arq("A.MOV", 10)]);
    await tick();
    expect(ouvinte).toHaveBeenCalled();
    sair();
  });

  it("07c2: pausada, nada começa até retomar; o take vai junto e aoEnviar roda depois de enviado", async () => {
    const { g, deps } = montar();
    const aoEnviar = vi.fn();
    const take = {
      jeito: 1 as const,
      cenario: 1,
      parte: "gancho" as const,
      k: "g1",
      n: "G1",
      tentativa: 1,
      boa: false,
    };
    g.pausar();
    g.adicionar(S, [arq("c1-gancho-G1-t1.mp4", 10)], { take, aoEnviar });
    await tick();
    expect(deps.enviar).toHaveBeenCalledTimes(1);
    const opcoes = (deps.enviar as ReturnType<typeof vi.fn>).mock.calls[0][1];
    expect(opcoes.take).toEqual(take);
    let liberou = false;
    void opcoes.liberado().then(() => (liberou = true));
    await tick();
    expect(liberou).toBe(false);
    g.retomar();
    await tick();
    expect(liberou).toBe(true);
    await tick();
    expect(aoEnviar).toHaveBeenCalled();
  });
});
