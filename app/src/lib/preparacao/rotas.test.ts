// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { curadoriaExemplo, roteiroExemplo } from "./__dourado__/fixtures";
import { tratarSessao, type DepsSessao } from "./rotas";

const ORIGEM = "https://creatorstaffy.com.br";
const C = "11111111-1111-4111-8111-111111111111";
const P = "66666666-6666-4666-8666-666666666666";
const P2 = "77777777-7777-4777-8777-777777777777";
const G = "55555555-5555-4555-8555-555555555555";
const S = "44444444-4444-4444-8444-444444444444";
const pedido = (
  acao: string,
  corpo: unknown,
  extra: Record<string, string> = {},
) =>
  new Request(`${ORIGEM}/api/sessao/${acao}`, {
    method: "POST",
    headers: { origin: ORIGEM, "content-type": "application/json", ...extra },
    body: JSON.stringify(corpo),
  });

function montar(
  o: {
    papel?: string;
    roteiro?: boolean;
    mandar?: boolean;
    salvar?: Awaited<ReturnType<DepsSessao["salvar"]>>;
    reeditar?: Awaited<ReturnType<DepsSessao["reeditar"]>>;
  } = {},
) {
  const deps: DepsSessao = {
    usuario: async () => ({ id: "u" }),
    creatorAtual: async () => ({ id: C, papel: (o.papel ?? "dona") as "dona" }),
    produtoDoCompromisso: vi.fn(async () => P2),
    roteiroAtual: vi.fn(async () =>
      o.roteiro === false ? null : roteiroExemplo(),
    ),
    curadoria: vi.fn(async () => curadoriaExemplo()),
    preparar: vi.fn(async () => S),
    salvar: vi.fn(
      async () =>
        o.salvar ?? {
          ok: true as const,
          updatedAt: "2026-12-03T10:00:00.123456+00:00",
        },
    ),
    mandar: vi.fn(async () => (o.mandar === false ? null : "job-1")),
    editado: vi.fn(async () => {}),
    nomeDoProduto: vi.fn(async (id: string) => (id === P ? "Blusa" : null)),
    criarAvulso: vi.fn(async () => S),
    brutos: vi.fn(async () => [
      {
        id: "b1",
        nome: "IMG_1.MOV",
        tamanho: 1000,
        status: "enviado" as const,
        ordem: 1,
      },
    ]),
    marcarBoa: vi.fn(async () => true),
    paraLixeira: vi.fn(async () => true),
    reeditar: vi.fn(async () => o.reeditar ?? { jobId: "job-2" }),
    ler: vi.fn(async (id: string) =>
      id === S
        ? {
            id: S,
            status: "gravando",
            config: {},
            roteiro: {},
            tempos: {},
            updated_at: "v9",
          }
        : null,
    ),
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
  return deps;
}
const salvarCorpo = (extra: Record<string, unknown> = {}) => ({
  id: S,
  base: "2026-12-03T09:00:00.000001+00:00",
  status: "preparando",
  config: { cen: 2 },
  roteiro: { ganchos: [] },
  tempos: { prep_ini: 1 },
  eventos: [
    {
      tipo: "editar",
      alvo_tipo: "sessao.ganchos",
      alvo_id: `${S}#0`,
      antes: "a",
      depois: "b",
    },
  ],
  ...extra,
});

describe("criar", () => {
  it("gravação da agenda: usa o produto da gravação e monta a sessão nova", async () => {
    const d = montar();
    const r = await tratarSessao(
      "criar",
      pedido("criar", {
        compromissoId: G,
        inicioOriginal: "2026-12-05T12:00:00Z",
        produtoId: P,
      }),
      d,
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ id: S });
    expect(d.roteiroAtual).toHaveBeenCalledWith(P2);
    expect(d.preparar).toHaveBeenCalledWith(
      expect.objectContaining({
        compromissoId: G,
        inicioOriginal: "2026-12-05T12:00:00.000Z",
        produtoId: P2,
        tipo: "normal",
        roteiro: expect.objectContaining({ mod_sel: expect.any(Array) }),
        config: expect.objectContaining({ nvid: 30, corpo: "12", cen: null }),
      }),
    );
  });
  it("produto sem roteiro → 409 sem_roteiro", async () => {
    const r = await tratarSessao(
      "criar",
      pedido("criar", { produtoId: P }),
      montar({ roteiro: false }),
    );
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erro: "sem_roteiro" });
  });
  it("vídeo único com formato do produto", async () => {
    const d = montar();
    expect(
      (
        await tratarSessao(
          "criar",
          pedido("criar", { produtoId: P, tipo: "unico", formato: "tryon" }),
          d,
        )
      ).status,
    ).toBe(200);
    expect(d.preparar).toHaveBeenCalledWith(
      expect.objectContaining({
        compromissoId: null,
        tipo: "unico",
        config: expect.objectContaining({ tipo: "unico", formato: "tryon" }),
      }),
    );
    expect(
      (
        await tratarSessao(
          "criar",
          pedido("criar", { produtoId: P, tipo: "unico", formato: "xx" }),
          d,
        )
      ).status,
    ).toBe(400);
  });
  it("mentora → 403", async () => {
    expect(
      (
        await tratarSessao(
          "criar",
          pedido("criar", { produtoId: P }),
          montar({ papel: "mentora" }),
        )
      ).status,
    ).toBe(403);
  });
  it("gravação que não aparece para quem pediu → 404", async () => {
    const d = montar();
    vi.mocked(d.produtoDoCompromisso).mockResolvedValueOnce(null);
    expect(
      (
        await tratarSessao(
          "criar",
          pedido("criar", { compromissoId: G, produtoId: P }),
          d,
        )
      ).status,
    ).toBe(404);
  });
});

describe("salvar", () => {
  it.each(["gravando", "bruto"])(
    "aceita a etapa %s (a gravação salva por aqui)",
    async (status) => {
      const d = montar();
      const r = await tratarSessao(
        "salvar",
        pedido("salvar", salvarCorpo({ status })),
        d,
      );
      expect(r.status).toBe(200);
      expect(d.salvar).toHaveBeenCalledWith(
        expect.objectContaining({ status }),
      );
    },
  );
  it("repassa e devolve a versão nova", async () => {
    const d = montar();
    const r = await tratarSessao("salvar", pedido("salvar", salvarCorpo()), d);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      updated_at: "2026-12-03T10:00:00.123456+00:00",
    });
    expect(d.salvar).toHaveBeenCalledWith(
      expect.objectContaining({
        id: S,
        base: "2026-12-03T09:00:00.000001+00:00",
        status: "preparando",
      }),
    );
  });
  it("versão diferente → 409 com a sessão atual", async () => {
    const atual = {
      id: S,
      status: "preparando",
      config: {},
      roteiro: {},
      tempos: {},
      updated_at: "x",
    };
    const r = await tratarSessao(
      "salvar",
      pedido("salvar", salvarCorpo()),
      montar({ salvar: { ok: false, sessao: atual } }),
    );
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ sessao: atual });
  });
  it("corpo inválido → 400; status fora da preparação → 400; grande demais → 413", async () => {
    const d = montar();
    expect(
      (
        await tratarSessao(
          "salvar",
          pedido("salvar", salvarCorpo({ config: "x" })),
          d,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await tratarSessao(
          "salvar",
          pedido("salvar", salvarCorpo({ status: "gravado" })),
          d,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await tratarSessao(
          "salvar",
          pedido("salvar", salvarCorpo({ eventos: [{ tipo: "apagar" }] })),
          d,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await tratarSessao(
          "salvar",
          pedido("salvar", salvarCorpo(), {
            "content-length": String(300 * 1024),
          }),
          d,
        )
      ).status,
    ).toBe(413);
    expect(d.salvar).not.toHaveBeenCalled();
  });
  it("mentora → 403", async () => {
    expect(
      (
        await tratarSessao(
          "salvar",
          pedido("salvar", salvarCorpo()),
          montar({ papel: "mentora" }),
        )
      ).status,
    ).toBe(403);
  });
});

describe("mandar, editado, avulso e ler (07c1)", () => {
  const J = "88888888-8888-4888-8888-888888888888";
  it("mandar devolve o pedido; sem bruto pronto → 409 sem_bruto; mentora → 403", async () => {
    const r = await tratarSessao(
      "mandar",
      pedido("mandar", { id: S }),
      montar(),
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ jobId: "job-1" });
    const sem = await tratarSessao(
      "mandar",
      pedido("mandar", { id: S }),
      montar({ mandar: false }),
    );
    expect(sem.status).toBe(409);
    expect(await sem.json()).toEqual({ erro: "sem_bruto" });
    expect(
      (
        await tratarSessao(
          "mandar",
          pedido("mandar", { id: S }),
          montar({ papel: "mentora" }),
        )
      ).status,
    ).toBe(403);
  });
  it("editado repassa o pedido; mentora → 403", async () => {
    const d = montar();
    expect(
      (await tratarSessao("editado", pedido("editado", { jobId: J }), d))
        .status,
    ).toBe(200);
    expect(d.editado).toHaveBeenCalledWith(J);
    expect(
      (
        await tratarSessao(
          "editado",
          pedido("editado", { jobId: J }),
          montar({ papel: "mentora" }),
        )
      ).status,
    ).toBe(403);
  });
  const pedidoAvulso = {
    o_que: { cortes: true, audio: true, textos: true, curto: false },
    obs: "deixar mais dinâmico",
  };
  it("avulso sem produto e sem nome → 400; com nome cria com o pedido", async () => {
    const d = montar();
    expect(
      (
        await tratarSessao(
          "avulso",
          pedido("avulso", { pedido: pedidoAvulso }),
          d,
        )
      ).status,
    ).toBe(400);
    const r = await tratarSessao(
      "avulso",
      pedido("avulso", { nome: "Biquíni listrado", pedido: pedidoAvulso }),
      d,
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ id: S });
    expect(d.criarAvulso).toHaveBeenCalledWith(C, {
      produtoId: null,
      produtoNome: "Biquíni listrado",
      pedido: pedidoAvulso,
    });
  });
  it("avulso com produto usa o nome do produto; produto que não aparece → 404; mentora → 403", async () => {
    const d = montar();
    await tratarSessao(
      "avulso",
      pedido("avulso", { produtoId: P, pedido: pedidoAvulso }),
      d,
    );
    expect(d.criarAvulso).toHaveBeenCalledWith(C, {
      produtoId: P,
      produtoNome: "Blusa · avulso",
      pedido: pedidoAvulso,
    });
    expect(
      (
        await tratarSessao(
          "avulso",
          pedido("avulso", { produtoId: P2, pedido: pedidoAvulso }),
          d,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await tratarSessao(
          "avulso",
          pedido("avulso", { nome: "Biquíni", pedido: pedidoAvulso }),
          montar({ papel: "mentora" }),
        )
      ).status,
    ).toBe(403);
  });
  it("ler devolve a versão atual (mentora também lê)", async () => {
    const r = await tratarSessao(
      "ler",
      pedido("ler", { id: S }),
      montar({ papel: "mentora" }),
    );
    expect(r.status).toBe(200);
    expect((await r.json()).sessao.updated_at).toBe("v9");
    expect(
      (await tratarSessao("ler", pedido("ler", { id: P }), montar())).status,
    ).toBe(404);
  });
});

describe("brutos da sessão", () => {
  it("lista os brutos (mentora também)", async () => {
    const r = await tratarSessao(
      "brutos",
      pedido("brutos", { id: S }),
      montar({ papel: "mentora" }),
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      brutos: [
        {
          id: "b1",
          nome: "IMG_1.MOV",
          tamanho: 1000,
          status: "enviado",
          ordem: 1,
        },
      ],
    });
  });
});

describe("takes do 07c2", () => {
  const B = "33333333-3333-4333-8333-333333333333";
  it("boa: marca no servidor; mentora não pode", async () => {
    const d = montar();
    expect(
      (await tratarSessao("boa", pedido("boa", { brutoId: B, boa: true }), d))
        .status,
    ).toBe(200);
    expect(d.marcarBoa).toHaveBeenCalledWith(B, true);
    expect(
      (
        await tratarSessao(
          "boa",
          pedido("boa", { brutoId: B, boa: true }),
          montar({ papel: "mentora" }),
        )
      ).status,
    ).toBe(403);
  });
  it("lixeira: tira um bruto enviado; inexistente 404", async () => {
    const d = montar();
    expect(
      (await tratarSessao("lixeira", pedido("lixeira", { brutoId: B }), d))
        .status,
    ).toBe(200);
    expect(d.paraLixeira).toHaveBeenCalledWith(B);
    d.paraLixeira = vi.fn(async () => false);
    expect(
      (await tratarSessao("lixeira", pedido("lixeira", { brutoId: B }), d))
        .status,
    ).toBe(404);
  });

  it("lixeira: só a dona manda bruto para a lixeira", async () => {
    const d = montar({ papel: "operador" });
    expect(
      (await tratarSessao("lixeira", pedido("lixeira", { brutoId: B }), d))
        .status,
    ).toBe(403);
    expect(d.paraLixeira).not.toHaveBeenCalled();
  });
});

describe("nível da edição (08c)", () => {
  it("mandar leva o nível; sem nível = pro; nível desconhecido → 400", async () => {
    const d = montar();
    expect(
      (
        await tratarSessao(
          "mandar",
          pedido("mandar", { id: S, nivel: "pro_max" }),
          d,
        )
      ).status,
    ).toBe(200);
    expect(d.mandar).toHaveBeenCalledWith(S, "pro_max");
    const e = montar();
    await tratarSessao("mandar", pedido("mandar", { id: S }), e);
    expect(e.mandar).toHaveBeenCalledWith(S, "pro");
    expect(
      (
        await tratarSessao(
          "mandar",
          pedido("mandar", { id: S, nivel: "x" }),
          montar(),
        )
      ).status,
    ).toBe(400);
  });
  it("reeditar leva o nível quando ela escolhe", async () => {
    const d = montar();
    await tratarSessao(
      "reeditar",
      pedido("reeditar", { id: S, motivo: "cortes ruins", nivel: "pro" }),
      d,
    );
    expect(d.reeditar).toHaveBeenCalledWith(S, "cortes ruins", "pro");
  });
});

describe("reeditar (07h)", () => {
  it("cria a nova edição com o motivo sem espaços nas pontas", async () => {
    const d = montar();
    const r = await tratarSessao(
      "reeditar",
      pedido("reeditar", { id: S, motivo: "  cortes ruins  " }),
      d,
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ jobId: "job-2" });
    expect(d.reeditar).toHaveBeenCalledWith(S, "cortes ruins", null);
  });
  it("recusa do banco vira 409 com o código", async () => {
    const r = await tratarSessao(
      "reeditar",
      pedido("reeditar", { id: S, motivo: "cortes ruins" }),
      montar({ reeditar: { erro: "bruto_apagado" } }),
    );
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erro: "bruto_apagado" });
  });
  it("motivo curto → 400; mentora → 403", async () => {
    expect(
      (
        await tratarSessao(
          "reeditar",
          pedido("reeditar", { id: S, motivo: "  a " }),
          montar(),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await tratarSessao(
          "reeditar",
          pedido("reeditar", { id: S, motivo: "cortes ruins" }),
          montar({ papel: "mentora" }),
        )
      ).status,
    ).toBe(403);
  });
});
