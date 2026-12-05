// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { enviarArquivo, MENSAGEM_FALHA, type OpcoesEnvio } from "./enviador";

const S = "22222222-2222-4222-8222-222222222222";
const PARTE = 10;

function guardadoFalso() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  };
}

function servidorFalso() {
  const recebidas = new Map<number, { etag: string; bytes: number }>();
  const chamadas: { acao: string; corpo: Record<string, unknown> }[] = [];
  let status = "enviando";
  const api = vi.fn(async (acao: string, corpo: unknown) => {
    chamadas.push({ acao, corpo: corpo as Record<string, unknown> });
    const c = corpo as Record<string, unknown>;
    if (acao === "iniciar")
      return {
        brutoId: "b1",
        tamanhoParte: PARTE,
        partes: Math.ceil((c.tamanho as number) / PARTE),
      };
    if (acao === "assinar")
      return {
        urls: (c.partes as number[]).map((n) => ({ n, url: `u/${n}` })),
      };
    if (acao === "estado")
      return {
        status,
        tamanhoParte: PARTE,
        partes: [...recebidas].map(([n, p]) => ({ n, ...p })),
      };
    if (acao === "concluir") return { status: (status = "enviado") };
    if (acao === "cancelar") return { status: (status = "falhou") };
    throw new Error(acao);
  });
  const enviadas: number[] = [];
  const enviarParte = vi.fn(
    async (url: string, pedaco: Blob, aoProgresso: (b: number) => void) => {
      const n = Number(url.split("/")[1]);
      enviadas.push(n);
      aoProgresso(pedaco.size);
      recebidas.set(n, { etag: `"e${n}"`, bytes: pedaco.size });
      return `"e${n}"`;
    },
  );
  return { api, enviarParte, enviadas, chamadas, recebidas };
}

const arquivo = () =>
  new File([new Uint8Array(4 * PARTE - 3)], "IMG_1.MOV", {
    type: "",
    lastModified: 1700000000000,
  });
const base = (extra: Partial<OpcoesEnvio> = {}): OpcoesEnvio => ({
  sessaoId: S,
  ordem: 1,
  esperar: async () => {},
  ...extra,
});

describe("enviarArquivo", () => {
  it("envia as 4 partes com no máximo `paralelo` ao mesmo tempo e conclui", async () => {
    const srv = servidorFalso();
    let ativos = 0;
    let pico = 0;
    const enviarParte = vi.fn(
      async (url: string, pedaco: Blob, p: (b: number) => void) => {
        ativos++;
        pico = Math.max(pico, ativos);
        await new Promise((r) => setTimeout(r, 5));
        ativos--;
        return srv.enviarParte(url, pedaco, p);
      },
    );
    const guardado = guardadoFalso();
    const r = await enviarArquivo(
      arquivo(),
      base({ api: srv.api, enviarParte, guardado, paralelo: 2 }),
    );
    expect(r).toEqual({ brutoId: "b1" });
    expect(pico).toBe(2);
    expect(srv.enviadas.sort()).toEqual([1, 2, 3, 4]);
    const concluir = srv.chamadas.find((c) => c.acao === "concluir")!;
    expect(concluir.corpo).toEqual({
      brutoId: "b1",
      partes: [1, 2, 3, 4].map((n) => ({ n, etag: `"e${n}"` })),
    });
    expect(srv.chamadas[0]).toEqual({
      acao: "iniciar",
      corpo: {
        sessaoId: S,
        nome: "IMG_1.MOV",
        tamanho: 37,
        tipo: "",
        ordem: 1,
      },
    });
    expect(guardado.m.size).toBe(0);
  });

  it("parte que falha 2 vezes passa na 3ª, com espera de 1 s e 2 s", async () => {
    const srv = servidorFalso();
    let falhas = 0;
    const esperar = vi.fn(async () => {});
    const enviarParte = vi.fn(
      async (url: string, pedaco: Blob, p: (b: number) => void) => {
        if (url === "u/2" && falhas < 2) {
          falhas++;
          throw new Error("rede");
        }
        return srv.enviarParte(url, pedaco, p);
      },
    );
    await enviarArquivo(
      arquivo(),
      base({ api: srv.api, enviarParte, esperar, guardado: guardadoFalso() }),
    );
    expect(esperar.mock.calls).toEqual([[1000], [2000]]);
    expect(srv.recebidas.size).toBe(4);
  });

  it("retoma: depois de cair com 2 partes enviadas, só manda as partes 3 e 4", async () => {
    const srv = servidorFalso();
    const guardado = guardadoFalso();
    const quebra = vi.fn(
      async (url: string, pedaco: Blob, p: (b: number) => void) => {
        if (url === "u/3" || url === "u/4") throw new Error("caiu");
        return srv.enviarParte(url, pedaco, p);
      },
    );
    await expect(
      enviarArquivo(
        arquivo(),
        base({
          api: srv.api,
          enviarParte: quebra,
          guardado,
          paralelo: 1,
          tentativas: 1,
        }),
      ),
    ).rejects.toThrow(MENSAGEM_FALHA);
    expect(guardado.m.size).toBe(1);

    srv.enviadas.length = 0;
    srv.chamadas.length = 0;
    await enviarArquivo(
      arquivo(),
      base({ api: srv.api, enviarParte: srv.enviarParte, guardado }),
    );
    expect(srv.chamadas[0].acao).toBe("estado");
    expect(srv.chamadas.some((c) => c.acao === "iniciar")).toBe(false);
    expect(srv.enviadas.sort()).toEqual([3, 4]);
    expect(guardado.m.size).toBe(0);
  });

  it("progresso chega ao total, contando as partes já enviadas na retomada", async () => {
    const srv = servidorFalso();
    const progresso: [number, number][] = [];
    await enviarArquivo(
      arquivo(),
      base({
        api: srv.api,
        enviarParte: srv.enviarParte,
        guardado: guardadoFalso(),
        aoProgredir: (e, t) => progresso.push([e, t]),
      }),
    );
    expect(progresso.at(-1)).toEqual([37, 37]);
    expect(progresso.every(([e, t]) => e <= t)).toBe(true);
  });

  it("cancelar pelo sinal chama cancelar e apaga a marca", async () => {
    const srv = servidorFalso();
    const guardado = guardadoFalso();
    const controle = new AbortController();
    const enviarParte = vi.fn(
      async (url: string, pedaco: Blob, p: (b: number) => void) => {
        controle.abort();
        return srv.enviarParte(url, pedaco, p);
      },
    );
    await expect(
      enviarArquivo(
        arquivo(),
        base({
          api: srv.api,
          enviarParte,
          guardado,
          paralelo: 1,
          sinal: controle.signal,
        }),
      ),
    ).rejects.toThrow(/cancelado/i);
    expect(srv.chamadas.some((c) => c.acao === "cancelar")).toBe(true);
    expect(srv.chamadas.some((c) => c.acao === "concluir")).toBe(false);
    expect(guardado.m.size).toBe(0);
  });

  it("esgotou as tentativas → mensagem para a creator e marca mantida", async () => {
    const srv = servidorFalso();
    const guardado = guardadoFalso();
    const enviarParte = vi.fn(async () => {
      throw new Error("rede");
    });
    await expect(
      enviarArquivo(
        arquivo(),
        base({ api: srv.api, enviarParte, guardado, tentativas: 3 }),
      ),
    ).rejects.toThrow(
      "Não deu para enviar. Confira a internet e tente de novo.",
    );
    expect(guardado.m.size).toBe(1);
    expect(srv.chamadas.some((c) => c.acao === "cancelar")).toBe(false);
  });

  it("marca de um envio que o servidor não conhece mais → começa de novo", async () => {
    const srv = servidorFalso();
    const guardado = guardadoFalso();
    const f = arquivo();
    guardado.setItem(
      `cs-envio:${S}:${f.name}:${f.size}:${f.lastModified}`,
      "velho",
    );
    const api = vi.fn(async (acao: string, corpo: unknown) => {
      if (acao === "estado")
        throw Object.assign(new Error("404"), { status: 404 });
      return srv.api(acao, corpo);
    });
    await enviarArquivo(
      f,
      base({ api, enviarParte: srv.enviarParte, guardado }),
    );
    expect(api.mock.calls.map((c) => c[0])).toContain("iniciar");
  });

  it("parte parada (sem progresso) é abortada e tentada de novo", async () => {
    const srv = servidorFalso();
    let primeira = true;
    const enviarParte = vi.fn(
      async (
        url: string,
        pedaco: Blob,
        p: (b: number) => void,
        sinal?: AbortSignal,
      ) => {
        if (url === "u/1" && primeira) {
          primeira = false;
          // Safari suspendeu a aba: nada acontece até alguém abortar.
          return new Promise<string>((_ok, falha) =>
            sinal?.addEventListener("abort", () =>
              falha(new Error("abortado")),
            ),
          );
        }
        return srv.enviarParte(url, pedaco, p);
      },
    );
    const esperar = vi.fn(async () => {});
    await enviarArquivo(
      arquivo(),
      base({
        api: srv.api,
        enviarParte,
        esperar,
        guardado: guardadoFalso(),
        semProgressoMs: 20,
      }),
    );
    expect(enviarParte.mock.calls.filter((c) => c[0] === "u/1")).toHaveLength(
      2,
    );
    expect(srv.recebidas.size).toBe(4);
  });

  it("cancelar aborta a parte que está indo", async () => {
    const srv = servidorFalso();
    const controle = new AbortController();
    let abortada = false;
    const enviarParte = vi.fn(
      async (
        _url: string,
        _pedaco: Blob,
        _p: (b: number) => void,
        sinal?: AbortSignal,
      ) => {
        setTimeout(() => controle.abort(), 5);
        return new Promise<string>((_ok, falha) =>
          sinal?.addEventListener("abort", () => {
            abortada = true;
            falha(new Error("abortado"));
          }),
        );
      },
    );
    await expect(
      enviarArquivo(
        arquivo(),
        base({
          api: srv.api,
          enviarParte,
          guardado: guardadoFalso(),
          paralelo: 1,
          sinal: controle.signal,
        }),
      ),
    ).rejects.toThrow(/cancelado/i);
    expect(abortada).toBe(true);
  });
});

describe("07c2", () => {
  it("espera liberar antes de cada parte e manda a marca do take no iniciar", async () => {
    const sv = servidorFalso();
    let solta: () => void = () => {};
    let liberadas = 0;
    const liberado = vi.fn(() =>
      liberadas++ === 0
        ? new Promise<void>((r) => (solta = r))
        : Promise.resolve(),
    );
    const take = {
      jeito: 1 as const,
      cenario: 1,
      parte: "gancho" as const,
      k: "g1",
      n: "G1",
      tentativa: 1,
      boa: false,
    };
    const p = enviarArquivo(
      arquivo(),
      base({
        api: sv.api,
        enviarParte: sv.enviarParte,
        guardado: guardadoFalso(),
        paralelo: 1,
        liberado,
        take,
      }),
    );
    await new Promise((r) => setTimeout(r, 5));
    expect(sv.enviadas).toEqual([]);
    expect(sv.chamadas[0]).toMatchObject({ acao: "iniciar", corpo: { take } });
    solta();
    await p;
    expect(sv.enviadas).toEqual([1, 2, 3, 4]);
  });
});
