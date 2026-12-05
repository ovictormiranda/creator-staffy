import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { curadoriaExemplo, roteiroExemplo } from "./__dourado__/fixtures";
import { aplicar } from "./acoes";
import { novaSessao, separar } from "./sessao";
import type { Sessao } from "./tipos";
import { useSalvamento } from "./useSalvamento";

const ctx = { roteiro: roteiroExemplo(), curadoria: curadoriaExemplo() };
const S = "44444444-4444-4444-8444-444444444444";
const base = (): Sessao =>
  ({
    ...novaSessao(roteiroExemplo(), 1000),
    id: S,
    tipo: "normal",
    produto_id: "p",
  }) as Sessao;
const V0 = "2026-12-03T10:00:00.000001+00:00";
const resposta = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { "content-type": "application/json" },
  });
const corpoDe = (f: ReturnType<typeof vi.fn>, n: number) =>
  JSON.parse((f.mock.calls[n][1] as RequestInit).body as string);

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.useFakeTimers();
  fetchMock = vi.fn(async () => resposta(200, { updated_at: "v1" }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useSalvamento", () => {
  it("3 ações em 500 ms viram 1 salvamento, 1 s depois da última, com os eventos", async () => {
    const { result } = renderHook(() =>
      useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
        podeEditar: true,
      }),
    );
    act(() => {
      result.current.despachar({ t: "trocar", kind: "ganchos", k: 0 });
    });
    await act(async () => vi.advanceTimersByTime(250));
    act(() => {
      result.current.despachar({ t: "trocar", kind: "ctas", k: 0 });
      result.current.despachar({ t: "plano", cen: 2 });
    });
    await act(async () => vi.advanceTimersByTime(900));
    expect(fetchMock).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(200));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const corpo = corpoDe(fetchMock, 0);
    expect(corpo).toMatchObject({
      id: S,
      base: V0,
      status: "preparando",
      config: expect.objectContaining({ cen: 2 }),
    });
    expect(corpo.eventos.map((e: { tipo: string }) => e.tipo)).toEqual([
      "trocar",
      "trocar",
      "plano",
    ]);
    expect(result.current.estado).toBe("salvo");
    expect(result.current.sessao.cen).toBe(2);
  });

  it("conflito: pega a versão do outro aparelho, reaplica as mudanças dela e salva de novo", async () => {
    const doOutro = aplicar(
      base(),
      { t: "trocar", kind: "ctas", k: 1 },
      ctx,
    ).sessao;
    const linhaOutro = { id: S, ...separar(doOutro), updated_at: "v-outro" };
    fetchMock
      .mockResolvedValueOnce(resposta(409, { sessao: linhaOutro }))
      .mockResolvedValueOnce(resposta(200, { updated_at: "v2" }));
    const { result } = renderHook(() =>
      useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
        podeEditar: true,
      }),
    );
    act(() => {
      result.current.despachar({
        t: "editar",
        kind: "ganchos",
        k: 0,
        valores: { texto: "Meu gancho" },
      });
    });
    await act(async () => vi.advanceTimersByTime(1100));
    await act(async () => vi.advanceTimersByTime(10));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const segundo = corpoDe(fetchMock, 1);
    expect(segundo.base).toBe("v-outro");
    expect(segundo.roteiro.ganchos[0].hist.at(-1).texto).toBe("Meu gancho");
    expect(segundo.roteiro.ctas[1].i).toBe(1);
    expect(segundo.eventos).toHaveLength(1);
    expect(result.current.sessao.ganchos[0].hist.at(-1)?.texto).toBe(
      "Meu gancho",
    );
    expect(result.current.sessao.ctas[1].i).toBe(1);
    expect(result.current.estado).toBe("atualizado");
  });

  it("conflito em que o outro aparelho encolheu o plano: a ação perdida cai fora e o resto salva", async () => {
    const doOutro = aplicar(base(), { t: "plano", nvid: 20 }, ctx).sessao;
    fetchMock
      .mockResolvedValueOnce(
        resposta(409, {
          sessao: { id: S, ...separar(doOutro), updated_at: "v-outro" },
        }),
      )
      .mockResolvedValueOnce(resposta(200, { updated_at: "v2" }));
    const { result } = renderHook(() =>
      useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
        podeEditar: true,
      }),
    );
    act(() => {
      result.current.despachar({
        t: "editar",
        kind: "ganchos",
        k: 12,
        valores: { texto: "G13 meu" },
      });
      result.current.despachar({ t: "plano", cen: 2 });
    });
    await act(async () => vi.advanceTimersByTime(1100));
    await act(async () => vi.advanceTimersByTime(10));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const segundo = corpoDe(fetchMock, 1);
    expect(segundo.roteiro.ganchos).toHaveLength(10);
    expect(segundo.config.cen).toBe(2);
    expect(result.current.estado).toBe("atualizado");
  });

  it("conflito: o cronômetro é deste aparelho (a pausa aberta do outro não congela este)", async () => {
    const doOutro = aplicar(
      aplicar(base(), { t: "plano", cen: 3 }, ctx).sessao,
      { t: "pausar", agora: 5000 },
      ctx,
    ).sessao;
    fetchMock
      .mockResolvedValueOnce(
        resposta(409, {
          sessao: { id: S, ...separar(doOutro), updated_at: "v-outro" },
        }),
      )
      .mockResolvedValueOnce(resposta(200, { updated_at: "v2" }));
    const { result } = renderHook(() =>
      useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
        podeEditar: true,
      }),
    );
    act(
      () =>
        void result.current.despachar({ t: "trocar", kind: "ganchos", k: 0 }),
    );
    await act(async () => vi.advanceTimersByTime(1100));
    await act(async () => vi.advanceTimersByTime(10));
    const segundo = corpoDe(fetchMock, 1);
    expect(segundo.config.cen).toBe(3);
    expect(segundo.config.pausas).toBeUndefined();
    expect(result.current.sessao.pausas).toBeUndefined();
  });

  it("conflito em que a sessão já seguiu (outro aparelho mandou para edição): ações que não valem mais caem e não trava", async () => {
    const gravando = { ...base(), status: "gravando", rec_ini: 100 } as Sessao;
    const mandada = { ...gravando, status: "gravado", rec_fim: 900 } as Sessao;
    fetchMock.mockResolvedValueOnce(
      resposta(409, {
        sessao: { id: S, ...separar(mandada), updated_at: "v-mandada" },
      }),
    );
    const { result } = renderHook(() =>
      useSalvamento({ sessao: gravando, updatedAt: V0 }, ctx, {
        podeEditar: true,
      }),
    );
    act(() => void result.current.despachar({ t: "terminei", agora: 950 }));
    await act(async () => vi.advanceTimersByTime(1100));
    await act(async () => vi.advanceTimersByTime(6000));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.sessao.status).toBe("gravado");
    expect(result.current.estado).toBe("atualizado");
  });

  it("fechar a aba durante um salvamento: o resto sai logo depois, com keepalive", async () => {
    let soltar: (r: Response) => void = () => {};
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((r) => (soltar = r)),
    );
    const { result } = renderHook(() =>
      useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
        podeEditar: true,
        aoEsconder: () => ({ t: "pausar", agora: 7000 }),
      }),
    );
    act(() => void result.current.despachar({ t: "plano", cen: 3 }));
    await act(async () => vi.advanceTimersByTime(1100));
    act(
      () =>
        void result.current.despachar({ t: "trocar", kind: "ganchos", k: 1 }),
    );
    await act(async () => window.dispatchEvent(new Event("pagehide")));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => soltar(resposta(200, { updated_at: "v1" })));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((fetchMock.mock.calls[1][1] as RequestInit).keepalive).toBe(true);
    expect(corpoDe(fetchMock, 1).config.pausas).toEqual({
      prep: [[7000, null]],
    });
  });

  it("todo salvamento pequeno vai com keepalive", async () => {
    const { result } = renderHook(() =>
      useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
        podeEditar: true,
      }),
    );
    act(() => void result.current.despachar({ t: "plano", cen: 2 }));
    await act(async () => vi.advanceTimersByTime(1100));
    expect((fetchMock.mock.calls[0][1] as RequestInit).keepalive).toBe(true);
  });

  it("recusa do servidor (4xx) para de tentar e pede para recarregar", async () => {
    fetchMock.mockResolvedValue(resposta(403, { erro: "sem_permissao" }));
    const { result } = renderHook(() =>
      useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
        podeEditar: true,
      }),
    );
    act(() => void result.current.despachar({ t: "plano", cen: 2 }));
    await act(async () => vi.advanceTimersByTime(1100));
    expect(result.current.estado).toBe("parado");
    await act(async () => vi.advanceTimersByTime(20_000));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ação durante um salvamento espera a próxima rodada, com a base nova", async () => {
    let soltar: (r: Response) => void = () => {};
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((r) => (soltar = r)),
    );
    const { result } = renderHook(() =>
      useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
        podeEditar: true,
      }),
    );
    act(() => void result.current.despachar({ t: "plano", cen: 3 }));
    await act(async () => vi.advanceTimersByTime(1100));
    act(
      () =>
        void result.current.despachar({ t: "trocar", kind: "ganchos", k: 1 }),
    );
    await act(async () => soltar(resposta(200, { updated_at: "v1" })));
    await act(async () => vi.advanceTimersByTime(1100));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const segundo = corpoDe(fetchMock, 1);
    expect(segundo.base).toBe("v1");
    expect(segundo.eventos.map((e: { tipo: string }) => e.tipo)).toEqual([
      "trocar",
    ]);
  });

  it("ao esconder a aba salva na hora com keepalive", async () => {
    const { result } = renderHook(() =>
      useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
        podeEditar: true,
      }),
    );
    act(() => void result.current.despachar({ t: "plano", cen: 2 }));
    await act(async () => window.dispatchEvent(new Event("pagehide")));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0][1] as RequestInit).keepalive).toBe(true);
  });

  it("ao esconder a aba, a ação de saída (pausar) vai no mesmo salvamento", async () => {
    const { result } = renderHook(() =>
      useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
        podeEditar: true,
        aoEsconder: () => ({ t: "pausar", agora: 5000 }),
      }),
    );
    act(() => void result.current.despachar({ t: "plano", cen: 2 }));
    await act(async () => window.dispatchEvent(new Event("pagehide")));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(corpoDe(fetchMock, 0).config.pausas).toEqual({
      prep: [[5000, null]],
    });
  });

  it("mentora: nada muda e nada é salvo", async () => {
    const { result } = renderHook(() =>
      useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
        podeEditar: false,
      }),
    );
    act(() => void result.current.despachar({ t: "plano", cen: 2 }));
    await act(async () => vi.advanceTimersByTime(2000));
    await act(async () => window.dispatchEvent(new Event("pagehide")));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.sessao.cen).toBeNull();
  });

  it("falha de rede: mostra erro e tenta de novo sem perder a mudança", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("rede"));
    const { result } = renderHook(() =>
      useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
        podeEditar: true,
      }),
    );
    act(() => void result.current.despachar({ t: "plano", cen: 2 }));
    await act(async () => vi.advanceTimersByTime(1100));
    expect(result.current.estado).toBe("erro");
    await act(async () => vi.advanceTimersByTime(5100));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(corpoDe(fetchMock, 1).config.cen).toBe(2);
    expect(result.current.estado).toBe("salvo");
  });

  describe("atualização entre aparelhos", () => {
    const lerCom = (sessao: Sessao, versao: string) =>
      fetchMock.mockImplementation(async (url: string) =>
        String(url) === "/api/sessao/ler"
          ? resposta(200, {
              sessao: { id: S, ...separar(sessao), updated_at: versao },
            })
          : resposta(200, { updated_at: "v1" }),
      );
    const chamadasLer = () =>
      fetchMock.mock.calls.filter((c) => String(c[0]) === "/api/sessao/ler")
        .length;

    it("a marcação feita no outro aparelho aparece depois de 5 s", async () => {
      const doIpad = aplicar(
        base(),
        { t: "feito", k: "g2", v: true },
        ctx,
      ).sessao;
      lerCom(doIpad, "v-ipad");
      const { result } = renderHook(() =>
        useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
          podeEditar: true,
          atualizarCadaMs: 5000,
        }),
      );
      await act(async () => vi.advanceTimersByTime(4900));
      expect(result.current.sessao.feitos).toEqual({});
      await act(async () => vi.advanceTimersByTime(200));
      expect(result.current.sessao.feitos).toEqual({ g2: true });
    });

    it("com uma mudança esperando para salvar, não busca (o salvamento resolve); a mudança dele fica", async () => {
      const doIpad = aplicar(
        base(),
        { t: "feito", k: "g2", v: true },
        ctx,
      ).sessao;
      lerCom(doIpad, "v-ipad");
      const { result } = renderHook(() =>
        useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
          podeEditar: true,
          atualizarCadaMs: 5000,
          atrasoMs: 60_000,
        }),
      );
      act(
        () => void result.current.despachar({ t: "feito", k: "g5", v: true }),
      );
      await act(async () => vi.advanceTimersByTime(5100));
      expect(chamadasLer()).toBe(0);
      expect(result.current.sessao.feitos).toEqual({ g5: true });
    });

    it("aba escondida não busca; versão igual não muda nada", async () => {
      lerCom(base(), V0);
      const vis = vi
        .spyOn(document, "visibilityState", "get")
        .mockReturnValue("hidden");
      const { result } = renderHook(() =>
        useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
          podeEditar: true,
          atualizarCadaMs: 5000,
        }),
      );
      await act(async () => vi.advanceTimersByTime(5100));
      expect(chamadasLer()).toBe(0);
      vis.mockReturnValue("visible");
      const antes = result.current.sessao;
      await act(async () => vi.advanceTimersByTime(5100));
      expect(chamadasLer()).toBe(1);
      expect(result.current.sessao).toBe(antes);
    });

    it("resposta de leitura que chega depois de um salvamento é descartada (a marcação não some)", async () => {
      let soltarLer: (r: Response) => void = () => {};
      fetchMock.mockImplementation(async (url: string) => {
        if (String(url) === "/api/sessao/ler")
          return new Promise<Response>((r) => (soltarLer = r));
        return resposta(200, { updated_at: "v2" });
      });
      const { result } = renderHook(() =>
        useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
          podeEditar: true,
          atualizarCadaMs: 5000,
        }),
      );
      await act(async () => vi.advanceTimersByTime(5100));
      act(
        () => void result.current.despachar({ t: "feito", k: "g3", v: true }),
      );
      await act(async () => vi.advanceTimersByTime(1100));
      await act(async () =>
        soltarLer(
          resposta(200, {
            sessao: { id: S, ...separar(base()), updated_at: "v-velha" },
          }),
        ),
      );
      expect(result.current.sessao.feitos).toEqual({ g3: true });
    });

    it("idas e voltas da gravação feitas no outro aparelho valem aqui; a pausa da preparação deste aparelho fica", async () => {
      const local = {
        ...base(),
        status: "gravando",
        rec_ini: 100,
        pausas: { prep: [[10, 20]] },
      } as Sessao;
      const doIphone = {
        ...local,
        pausas: { prep: [[50, 60]], rec: [[300, 900]] },
      } as Sessao;
      lerCom(doIphone, "v-iphone");
      const { result } = renderHook(() =>
        useSalvamento({ sessao: local, updatedAt: V0 }, ctx, {
          podeEditar: true,
          atualizarCadaMs: 5000,
        }),
      );
      await act(async () => vi.advanceTimersByTime(5100));
      expect(result.current.sessao.pausas).toEqual({
        prep: [[10, 20]],
        rec: [[300, 900]],
      });
    });

    it("a mentora também recebe a versão nova (só lê)", async () => {
      lerCom(
        aplicar(base(), { t: "feito", k: "g1", v: true }, ctx).sessao,
        "v-x",
      );
      const { result } = renderHook(() =>
        useSalvamento({ sessao: base(), updatedAt: V0 }, ctx, {
          podeEditar: false,
          atualizarCadaMs: 5000,
        }),
      );
      await act(async () => vi.advanceTimersByTime(5100));
      expect(result.current.sessao.feitos).toEqual({ g1: true });
    });
  });
});
