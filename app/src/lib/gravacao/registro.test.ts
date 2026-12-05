import { ErroApi, marcaDe } from "@/lib/upload/enviador";
import { opfsFalso } from "./__teste__/opfsFalso";
import { criarGuarda } from "./guarda";
import { descartar, filaDosTakes, registrarTake } from "./registro";
import type { MarcaTake } from "./tentativas";

const S = "s1";
const M: MarcaTake = {
  jeito: 1,
  cenario: 1,
  parte: "gancho",
  k: "g1",
  n: "G1",
  tentativa: 1,
  boa: false,
};

function guardadoFalso() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  };
}
async function comUmTake(marca = M) {
  const guarda = criarGuarda(opfsFalso().raiz);
  const e = await guarda.abrir(S, marca, "video/mp4");
  await e.escrever(new Blob(["abc"]));
  const f = await e.fechar({ duracaoS: 3 });
  const [g] = await guarda.listar(S);
  return { guarda, g, f };
}

describe("registro dos takes", () => {
  it("registra uma vez: o envio depois retoma o mesmo bruto (sem iniciar de novo)", async () => {
    const { guarda, g, f } = await comUmTake();
    const guardado = guardadoFalso();
    const api = vi.fn(async () => ({
      brutoId: "b9",
      tamanhoParte: 10,
      partes: 1,
    }));
    expect(await registrarTake(g, f, 4, { api, guardado, guarda })).toBe("ok");
    expect(api).toHaveBeenCalledWith("iniciar", {
      sessaoId: S,
      nome: g.nome,
      tamanho: 3,
      tipo: "video/mp4",
      ordem: 4,
      take: { ...M, duracaoS: 3 },
    });
    expect(guardado.getItem(marcaDe(S, f))).toBe("b9");
    expect((await guarda.listar(S))[0].registrado).toBe(true);
    expect(
      await registrarTake({ ...g, registrado: true }, f, 4, {
        api,
        guardado,
        guarda,
      }),
    ).toBe("ok");
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("sem internet devolve offline e não marca; erro do servidor sobe", async () => {
    const { guarda, g, f } = await comUmTake();
    const offline = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(
      await registrarTake(g, f, 1, {
        api: offline,
        guardado: guardadoFalso(),
        guarda,
      }),
    ).toBe("offline");
    expect((await guarda.listar(S))[0].registrado).toBe(false);
    const recusa = vi.fn(async () => {
      throw new ErroApi(409, "etapa");
    });
    await expect(
      registrarTake(g, f, 1, {
        api: recusa,
        guardado: guardadoFalso(),
        guarda,
      }),
    ).rejects.toBeInstanceOf(ErroApi);
  });

  it("fila dos takes: registra o que faltou, enfileira tudo e apaga do aparelho só depois de enviado", async () => {
    const { guarda, g, f } = await comUmTake();
    const e2 = await guarda.abrir(S, { ...M, tentativa: 2 }, "video/mp4");
    await e2.fechar({});
    await guarda.marcar(S, g.nome, { registrado: true });
    const api = vi.fn(async () => ({
      brutoId: "b2",
      tamanhoParte: 10,
      partes: 1,
    }));
    const adicionados: {
      nome: string;
      aoEnviar?: () => void | Promise<void>;
    }[] = [];
    const envios = {
      adicionar: vi.fn(
        (
          _s: string,
          arqs: File[],
          o?: { aoEnviar?: () => void | Promise<void> },
        ) =>
          arqs.forEach((a) =>
            adicionados.push({ nome: a.name, aoEnviar: o?.aoEnviar }),
          ),
      ),
    };
    await filaDosTakes(S, {
      guarda,
      api,
      guardado: guardadoFalso(),
      envios,
      listar: async () => [
        {
          id: "x",
          nome: "y",
          tamanho: 1,
          status: "enviado" as const,
          ordem: 7,
        },
      ],
    });
    expect(api).toHaveBeenCalledTimes(1);
    expect(
      (api.mock.calls[0] as unknown as [string, unknown])[1],
    ).toMatchObject({ nome: "c1-gancho-G1-t2.mp4", ordem: 8 });
    expect(adicionados.map((a) => a.nome).sort()).toEqual(
      [f.name, "c1-gancho-G1-t2.mp4"].sort(),
    );
    await adicionados.find((a) => a.nome === f.name)!.aoEnviar!();
    expect((await guarda.listar(S)).map((x) => x.nome)).toEqual([
      "c1-gancho-G1-t2.mp4",
    ]);
  });

  it("descartar: guardado registrado cancela o bruto e apaga; enviado vai para a lixeira", async () => {
    const { guarda, g, f } = await comUmTake();
    const guardado = guardadoFalso();
    guardado.setItem(marcaDe(S, f), "b7");
    const tirar = vi.fn(async () => {});
    const lixeira = vi.fn(async () => {});
    const remover = vi.fn(async () => {});
    await descartar(
      { ...g, registrado: true },
      { guarda, guardado, tirar, lixeira, envios: { remover } },
    );
    expect(tirar).toHaveBeenCalledWith("b7");
    expect(await guarda.listar(S)).toEqual([]);
    expect(guardado.getItem(marcaDe(S, f))).toBeNull();
    await descartar(
      { brutoId: "b8", status: "enviado" },
      { guarda, guardado, tirar, lixeira, envios: { remover } },
    );
    expect(lixeira).toHaveBeenCalledWith("b8");
  });

  it("dois registros ao mesmo tempo do mesmo take chamam o servidor uma vez", async () => {
    const { guarda, g, f } = await comUmTake();
    let solta: (v: unknown) => void = () => {};
    const api = vi.fn(() => new Promise((r) => (solta = r)));
    const guardado = guardadoFalso();
    const a = registrarTake(g, f, 1, { api, guardado, guarda });
    const b = registrarTake(g, f, 1, { api, guardado, guarda });
    solta({ brutoId: "b1" });
    expect(await Promise.all([a, b])).toEqual(["ok", "ok"]);
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("descartar sem conseguir cancelar no servidor não apaga do aparelho e avisa", async () => {
    const { guarda, g, f } = await comUmTake();
    const guardado = guardadoFalso();
    guardado.setItem(marcaDe(S, f), "b7");
    const tirar = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(
      descartar(
        { ...g, registrado: true },
        {
          guarda,
          guardado,
          tirar,
          lixeira: vi.fn(),
          envios: { remover: vi.fn(async () => {}) },
        },
      ),
    ).rejects.toThrow();
    expect((await guarda.listar(S)).length).toBe(1);
    expect(guardado.getItem(marcaDe(S, f))).toBe("b7");
  });

  it("descartar do servidor: enviando ou falhou cancela; enviado vai para a lixeira", async () => {
    const tirar = vi.fn(async () => {});
    const lixeira = vi.fn(async () => {});
    await descartar({ brutoId: "b1", status: "enviando" }, { tirar, lixeira });
    await descartar({ brutoId: "b2", status: "falhou" }, { tirar, lixeira });
    await descartar({ brutoId: "b3", status: "enviado" }, { tirar, lixeira });
    expect(tirar.mock.calls.map((c) => (c as unknown[])[0])).toEqual([
      "b1",
      "b2",
    ]);
    expect(lixeira).toHaveBeenCalledWith("b3");
  });
});
