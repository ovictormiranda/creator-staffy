// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { R2 } from "@/lib/r2/cliente";
import {
  TAMANHO_PARTE,
  tratarUpload,
  type BrutoLido,
  type DepsUpload,
} from "./rotas";

const ORIGEM = "https://creatorstaffy.com.br";
const U = "99999999-9999-4999-8999-999999999999";
const C = "11111111-1111-4111-8111-111111111111";
const S = "22222222-2222-4222-8222-222222222222";
const B = "33333333-3333-4333-8333-333333333333";
const GB = 1024 ** 3;

function pedido(acao: string, corpo: unknown) {
  return new Request(`${ORIGEM}/api/upload/${acao}`, {
    method: "POST",
    headers: { origin: ORIGEM, "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
}

function montar(
  opcoes: {
    usuario?: boolean;
    escrita?: boolean;
    bruto?: Partial<BrutoLido> | null;
    tamanhoNoR2?: number | null;
    status?: string;
    pedidoNaFila?: boolean;
  } = {},
) {
  const bruto: BrutoLido | null =
    opcoes.bruto === null
      ? null
      : {
          id: B,
          creatorId: C,
          sessaoId: S,
          chave: `c/${C}/raw/${S}/${B}.mov`,
          uploadId: "up",
          tamanho: 2 * TAMANHO_PARTE + 10,
          status: "enviando",
          ...opcoes.bruto,
        };
  const r2 = {
    criarEnvio: vi.fn(async () => "up"),
    assinarParte: vi.fn(
      async (...a: [string, string, number]) => `https://r2/parte/${a[2]}`,
    ),
    listarPartes: vi.fn(
      async (): Promise<
        { n: number; etag: string; bytes: number }[] | null
      > => [{ n: 1, etag: '"a"', bytes: TAMANHO_PARTE }],
    ),
    concluir: vi.fn(
      async (...a: [string, string, { n: number; etag: string }[]]) => void a,
    ),
    cancelar: vi.fn(async () => {}),
    tamanho: vi.fn(async () =>
      opcoes.tamanhoNoR2 === undefined
        ? (bruto?.tamanho ?? 0)
        : opcoes.tamanhoNoR2,
    ),
    apagar: vi.fn(async () => {}),
    assinarLeitura: vi.fn(async () => "x"),
    listarTamanhos: vi.fn(async () => []),
    guardar: vi.fn(async () => {}),
  } satisfies R2;
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const deps: DepsUpload = {
    usuario: async () => (opcoes.usuario === false ? null : { id: U }),
    sessaoComEscrita: vi.fn(async (id: string) =>
      opcoes.escrita === false || id !== S
        ? null
        : {
            creatorId: C,
            status: opcoes.status ?? "bruto",
            pedidoNaFila: opcoes.pedidoNaFila ?? false,
          },
    ),
    brutos: {
      criar: vi.fn(async () => {}),
      ler: vi.fn(async () => bruto),
      marcar: vi.fn(async () => {}),
    },
    r2,
    novoId: () => B,
    log,
  };
  return { deps, r2, log };
}

const iniciar = (extra: Record<string, unknown> = {}) => ({
  sessaoId: S,
  nome: "IMG_0001.MOV",
  tamanho: 2 * GB,
  tipo: "video/quicktime",
  ordem: 1,
  ...extra,
});

describe("iniciar", () => {
  it("só aceita sessão com o bruto, ou já mandada com o pedido na fila (07c1)", async () => {
    expect(
      (
        await tratarUpload(
          "iniciar",
          pedido("iniciar", iniciar()),
          montar({ status: "preparando" }).deps,
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await tratarUpload(
          "iniciar",
          pedido("iniciar", iniciar()),
          montar({ status: "gravado" }).deps,
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await tratarUpload(
          "iniciar",
          pedido("iniciar", iniciar()),
          montar({ status: "gravado", pedidoNaFila: true }).deps,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await tratarUpload(
          "iniciar",
          pedido("iniciar", iniciar()),
          montar({ status: "bruto" }).deps,
        )
      ).status,
    ).toBe(200);
  });

  it("07c2: aceita a sessão gravando e grava a marca do take que veio junto", async () => {
    const take = {
      jeito: 1,
      cenario: 1,
      parte: "gancho",
      k: "g3",
      n: "G3",
      tentativa: 2,
      boa: false,
    };
    const { deps } = montar({ status: "gravando" });
    const r = await tratarUpload(
      "iniciar",
      pedido("iniciar", iniciar({ nome: "c1-gancho-G3-t2.mp4", take })),
      deps,
    );
    expect(r.status).toBe(200);
    expect(deps.brutos.criar).toHaveBeenCalledWith(
      expect.objectContaining({ meta: { take } }),
    );
    expect(
      (
        await tratarUpload(
          "iniciar",
          pedido("iniciar", iniciar({ take: { ...take, extra: 1 } })),
          montar({ status: "gravando" }).deps,
        )
      ).status,
    ).toBe(400);
    const sem = montar({ status: "bruto" });
    await tratarUpload("iniciar", pedido("iniciar", iniciar()), sem.deps);
    expect(sem.deps.brutos.criar).toHaveBeenCalledWith(
      expect.objectContaining({ meta: {} }),
    );
  });

  it("cria o envio e o bruto, com a chave gerada no servidor", async () => {
    const { deps, r2 } = montar();
    const r = await tratarUpload("iniciar", pedido("iniciar", iniciar()), deps);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      brutoId: B,
      tamanhoParte: 67108864,
      partes: 32,
    });
    expect(r2.criarEnvio).toHaveBeenCalledWith(
      `c/${C}/raw/${S}/${B}.mov`,
      "video/quicktime",
    );
    expect(deps.brutos.criar).toHaveBeenCalledWith({
      id: B,
      creatorId: C,
      sessaoId: S,
      nome: "IMG_0001.MOV",
      tamanho: 2 * GB,
      chave: `c/${C}/raw/${S}/${B}.mov`,
      uploadId: "up",
      ordem: 1,
      meta: {},
    });
  });

  it("iPhone com tipo vazio e .MOV maiúsculo é aceito; a chave sai .mov", async () => {
    const { deps, r2 } = montar();
    const r = await tratarUpload(
      "iniciar",
      pedido("iniciar", iniciar({ tipo: "", nome: "Bruto 1.MOV" })),
      deps,
    );
    expect(r.status).toBe(200);
    expect(r2.criarEnvio).toHaveBeenCalledWith(
      `c/${C}/raw/${S}/${B}.mov`,
      "video/quicktime",
    );
  });

  it.each([
    ["extensão .avi", { nome: "a.avi" }],
    ["tipo de imagem", { tipo: "image/jpeg" }],
    ["5 GB + 1 byte", { tamanho: 5 * GB + 1 }],
    ["tamanho 0", { tamanho: 0 }],
  ])("recusa %s com 400 arquivo", async (_n, extra) => {
    const { deps, r2 } = montar();
    const r = await tratarUpload(
      "iniciar",
      pedido("iniciar", iniciar(extra)),
      deps,
    );
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ erro: "arquivo" });
    expect(r2.criarEnvio).not.toHaveBeenCalled();
  });

  it("aceita exatamente 5 GB", async () => {
    const { deps } = montar();
    expect(
      (
        await tratarUpload(
          "iniciar",
          pedido("iniciar", iniciar({ tamanho: 5 * GB })),
          deps,
        )
      ).status,
    ).toBe(200);
  });

  it("sem login → 401; sem escrita (mentora ou outra creator) → 404", async () => {
    expect(
      (
        await tratarUpload(
          "iniciar",
          pedido("iniciar", iniciar()),
          montar({ usuario: false }).deps,
        )
      ).status,
    ).toBe(401);
    const { deps, r2 } = montar({ escrita: false });
    expect(
      (await tratarUpload("iniciar", pedido("iniciar", iniciar()), deps))
        .status,
    ).toBe(404);
    expect(r2.criarEnvio).not.toHaveBeenCalled();
  });

  it("o log não recebe nome do arquivo nem chave", async () => {
    const { deps, log } = montar();
    await tratarUpload(
      "iniciar",
      pedido("iniciar", iniciar({ nome: "segredo-da-vanessa.mov" })),
      deps,
    );
    const tudo = JSON.stringify([
      log.info.mock.calls,
      log.warn.mock.calls,
      log.error.mock.calls,
    ]);
    expect(tudo).not.toContain("segredo-da-vanessa");
    expect(tudo).not.toContain(`c/${C}`);
  });
});

describe("assinar", () => {
  it("devolve um link por parte pedida", async () => {
    const { deps } = montar();
    const r = await tratarUpload(
      "assinar",
      pedido("assinar", { brutoId: B, partes: [1, 3] }),
      deps,
    );
    expect(await r.json()).toEqual({
      urls: [
        { n: 1, url: "https://r2/parte/1" },
        { n: 3, url: "https://r2/parte/3" },
      ],
    });
  });

  it("parte 0 ou acima do total → 400", async () => {
    const { deps } = montar();
    expect(
      (
        await tratarUpload(
          "assinar",
          pedido("assinar", { brutoId: B, partes: [0] }),
          deps,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await tratarUpload(
          "assinar",
          pedido("assinar", { brutoId: B, partes: [4] }),
          deps,
        )
      ).status,
    ).toBe(400);
  });

  it("bruto inexistente ou de outra creator → 404; já enviado → 409", async () => {
    expect(
      (
        await tratarUpload(
          "assinar",
          pedido("assinar", { brutoId: B, partes: [1] }),
          montar({ bruto: null }).deps,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await tratarUpload(
          "assinar",
          pedido("assinar", { brutoId: B, partes: [1] }),
          montar({ escrita: false }).deps,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await tratarUpload(
          "assinar",
          pedido("assinar", { brutoId: B, partes: [1] }),
          montar({ bruto: { status: "enviado" } }).deps,
        )
      ).status,
    ).toBe(409);
  });
});

describe("estado", () => {
  it("lista as partes já recebidas pelo R2", async () => {
    const { deps } = montar();
    const r = await tratarUpload(
      "estado",
      pedido("estado", { brutoId: B }),
      deps,
    );
    expect(await r.json()).toEqual({
      status: "enviando",
      tamanhoParte: TAMANHO_PARTE,
      partes: [{ n: 1, etag: '"a"', bytes: TAMANHO_PARTE }],
    });
  });
});

describe("envio que sumiu do R2 (cancelado após 7 dias ou concluído sem registro)", () => {
  it("estado: objeto completo no R2 com o tamanho certo → marca enviado", async () => {
    const { deps, r2 } = montar();
    r2.listarPartes.mockResolvedValueOnce(null);
    const r = await tratarUpload(
      "estado",
      pedido("estado", { brutoId: B }),
      deps,
    );
    expect(await r.json()).toEqual({
      status: "enviado",
      tamanhoParte: TAMANHO_PARTE,
      partes: [],
    });
    expect(deps.brutos.marcar).toHaveBeenCalledWith(B, "enviado");
  });

  it("estado: sem objeto → marca falhou (o aparelho recomeça)", async () => {
    const { deps, r2 } = montar({ tamanhoNoR2: null });
    r2.listarPartes.mockResolvedValueOnce(null);
    const r = await tratarUpload(
      "estado",
      pedido("estado", { brutoId: B }),
      deps,
    );
    expect(await r.json()).toEqual({
      status: "falhou",
      tamanhoParte: TAMANHO_PARTE,
      partes: [],
    });
    expect(deps.brutos.marcar).toHaveBeenCalledWith(B, "falhou");
    expect(r2.apagar).not.toHaveBeenCalled();
  });

  it("estado: objeto com tamanho errado → falhou e objeto apagado", async () => {
    const { deps, r2 } = montar({ tamanhoNoR2: 5 });
    r2.listarPartes.mockResolvedValueOnce(null);
    const r = await tratarUpload(
      "estado",
      pedido("estado", { brutoId: B }),
      deps,
    );
    expect((await r.json()).status).toBe("falhou");
    expect(r2.apagar).toHaveBeenCalled();
  });

  it("concluir: R2 diz que o envio não existe, mas o objeto está completo → enviado", async () => {
    const { deps, r2 } = montar();
    r2.concluir.mockRejectedValueOnce(
      Object.assign(new Error("R2 POST 404"), { name: "ErroR2", status: 404 }),
    );
    const partes = [1, 2, 3].map((n) => ({ n, etag: `"${n}"` }));
    const r = await tratarUpload(
      "concluir",
      pedido("concluir", { brutoId: B, partes }),
      deps,
    );
    expect(await r.json()).toEqual({ status: "enviado" });
    expect(deps.brutos.marcar).toHaveBeenCalledWith(B, "enviado");
  });

  it("concluir: envio sumiu e não há objeto → 409 envio_perdido e falhou", async () => {
    const { deps, r2 } = montar({ tamanhoNoR2: null });
    r2.concluir.mockRejectedValueOnce(
      Object.assign(new Error("R2 POST 404"), { name: "ErroR2", status: 404 }),
    );
    const partes = [1, 2, 3].map((n) => ({ n, etag: `"${n}"` }));
    const r = await tratarUpload(
      "concluir",
      pedido("concluir", { brutoId: B, partes }),
      deps,
    );
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erro: "envio_perdido" });
    expect(deps.brutos.marcar).toHaveBeenCalledWith(B, "falhou");
  });
});

describe("concluir", () => {
  const partes = [
    { n: 1, etag: '"a"' },
    { n: 2, etag: '"b"' },
    { n: 3, etag: '"c"' },
  ];

  it("conclui e marca enviado; ETag com aspas repassado igual", async () => {
    const { deps, r2 } = montar();
    const r = await tratarUpload(
      "concluir",
      pedido("concluir", { brutoId: B, partes }),
      deps,
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ status: "enviado" });
    expect(r2.concluir).toHaveBeenCalledWith(
      `c/${C}/raw/${S}/${B}.mov`,
      "up",
      partes,
    );
    expect(deps.brutos.marcar).toHaveBeenCalledWith(B, "enviado");
  });

  it("tamanho no R2 diferente do informado → 409, falhou e objeto apagado", async () => {
    const { deps, r2 } = montar({ tamanhoNoR2: 123 });
    const r = await tratarUpload(
      "concluir",
      pedido("concluir", { brutoId: B, partes }),
      deps,
    );
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erro: "tamanho" });
    expect(deps.brutos.marcar).toHaveBeenCalledWith(B, "falhou");
    expect(r2.apagar).toHaveBeenCalledWith(`c/${C}/raw/${S}/${B}.mov`);
    expect(deps.brutos.marcar).not.toHaveBeenCalledWith(B, "enviado");
  });

  it("faltando parte ou parte repetida → 400 sem chamar o R2", async () => {
    const { deps, r2 } = montar();
    expect(
      (
        await tratarUpload(
          "concluir",
          pedido("concluir", { brutoId: B, partes: partes.slice(0, 2) }),
          deps,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await tratarUpload(
          "concluir",
          pedido("concluir", {
            brutoId: B,
            partes: [partes[0], partes[0], partes[2]],
          }),
          deps,
        )
      ).status,
    ).toBe(400);
    expect(r2.concluir).not.toHaveBeenCalled();
  });

  it("repetir o concluir de um bruto já enviado responde enviado sem refazer", async () => {
    const { deps, r2 } = montar({ bruto: { status: "enviado" } });
    const r = await tratarUpload(
      "concluir",
      pedido("concluir", { brutoId: B, partes }),
      deps,
    );
    expect(await r.json()).toEqual({ status: "enviado" });
    expect(r2.concluir).not.toHaveBeenCalled();
  });
});

describe("cancelar e erros", () => {
  it("cancelar aborta no R2 e marca falhou", async () => {
    const { deps, r2 } = montar();
    expect(
      (await tratarUpload("cancelar", pedido("cancelar", { brutoId: B }), deps))
        .status,
    ).toBe(200);
    expect(r2.cancelar).toHaveBeenCalledWith(`c/${C}/raw/${S}/${B}.mov`, "up");
    expect(deps.brutos.marcar).toHaveBeenCalledWith(B, "falhou");
  });

  it("falha do R2 vira 500 sem detalhes", async () => {
    const { deps, r2, log } = montar();
    r2.criarEnvio.mockRejectedValueOnce(new Error("R2 POST 500"));
    const r = await tratarUpload("iniciar", pedido("iniciar", iniciar()), deps);
    expect(r.status).toBe(500);
    expect(await r.json()).toEqual({ erro: "interno" });
    expect(log.error).toHaveBeenCalled();
  });

  it("pedido de outro site → 403", async () => {
    const { deps } = montar();
    const req = new Request(`${ORIGEM}/api/upload/iniciar`, {
      method: "POST",
      headers: { origin: "https://x.com", "content-type": "application/json" },
      body: "{}",
    });
    expect((await tratarUpload("iniciar", req, deps)).status).toBe(403);
  });
});
