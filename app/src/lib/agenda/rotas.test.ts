// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { tratarAgenda, type DepsAgenda, type SerieLida } from "./rotas";

const ORIGEM = "https://creatorstaffy.com.br";
const C = "11111111-1111-4111-8111-111111111111";
const ID = "55555555-5555-4555-8555-555555555555";
const P = "66666666-6666-4666-8666-666666666666";
const pedido = (acao: string, corpo: unknown) =>
  new Request(`${ORIGEM}/api/agenda/${acao}`, {
    method: "POST",
    headers: { origin: ORIGEM, "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });

function montar(
  opcoes: { usuario?: boolean; papel?: string; serie?: SerieLida | null } = {},
) {
  const serie: SerieLida | null =
    opcoes.serie === undefined
      ? {
          id: ID,
          creatorId: C,
          rrule: "FREQ=WEEKLY;BYDAY=TU",
          inicio: "2026-12-01T23:00:00.000Z",
        }
      : opcoes.serie;
  const deps: DepsAgenda = {
    usuario: async () => (opcoes.usuario === false ? null : { id: "u" }),
    creatorAtual: async () => ({
      id: C,
      papel: (opcoes.papel ?? "dona") as "dona",
    }),
    repo: {
      criar: vi.fn(async () => ({ id: "novo" })),
      ler: vi.fn(async () => serie),
      atualizar: vi.fn(async () => true),
      apagarLogico: vi.fn(async () => true),
      deslocarExcecoes: vi.fn(async () => {}),
      gravarExcecao: vi.fn(async () => {}),
    },
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
  return deps;
}
const base = (extra: Record<string, unknown> = {}) => ({
  tipo: "treino",
  titulo: "Treino",
  produtoId: null,
  diaInteiro: false,
  inicio: "2026-12-01T10:00:00.000Z",
  fim: "2026-12-01T11:00:00.000Z",
  rrule: "FREQ=WEEKLY;BYDAY=TU,TH",
  avisoMin: null,
  observacao: null,
  ...extra,
});

describe("criar", () => {
  it("treino sem visibilidade vai como so_eu; gravação como equipe", async () => {
    const d = montar();
    expect(
      (await tratarAgenda("criar", pedido("criar", base()), d)).status,
    ).toBe(200);
    expect(d.repo.criar).toHaveBeenCalledWith(
      C,
      expect.objectContaining({
        tipo: "treino",
        visibilidade: "so_eu",
        rrule: "FREQ=WEEKLY;BYDAY=TU,TH",
      }),
    );
    await tratarAgenda(
      "criar",
      pedido("criar", base({ tipo: "gravacao", produtoId: P })),
      d,
    );
    expect(d.repo.criar).toHaveBeenLastCalledWith(
      C,
      expect.objectContaining({ visibilidade: "equipe", produtoId: P }),
    );
  });
  it.each([
    ["gravação sem produto", { tipo: "gravacao" }, "produto"],
    ["rrule inválida", { rrule: "FREQ=YEARLY" }, "dados_invalidos"],
    ["fim antes do início", { fim: "2026-12-01T09:00:00.000Z" }, "horario"],
    ["aviso de 7 min", { avisoMin: 7 }, "dados_invalidos"],
    ["título vazio", { titulo: "  " }, "dados_invalidos"],
  ])("%s → 400", async (_n, extra, erro) => {
    const d = montar();
    const r = await tratarAgenda("criar", pedido("criar", base(extra)), d);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ erro });
    expect(d.repo.criar).not.toHaveBeenCalled();
  });
  it("sem login → 401; mentora → 403", async () => {
    expect(
      (
        await tratarAgenda(
          "criar",
          pedido("criar", base()),
          montar({ usuario: false }),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await tratarAgenda(
          "criar",
          pedido("criar", base()),
          montar({ papel: "mentora" }),
        )
      ).status,
    ).toBe(403);
  });
});

describe("editar", () => {
  it("todas: atualiza a série e não mexe nas exceções", async () => {
    const d = montar();
    expect(
      (
        await tratarAgenda(
          "editar",
          pedido("editar", {
            id: ID,
            escopo: "todas",
            dados: base({ titulo: "Treino novo" }),
          }),
          d,
        )
      ).status,
    ).toBe(200);
    expect(d.repo.atualizar).toHaveBeenCalledWith(
      ID,
      expect.objectContaining({ titulo: "Treino novo" }),
    );
    expect(d.repo.gravarExcecao).not.toHaveBeenCalled();
  });
  it("todas com novo horário desloca as ocorrências já marcadas junto (adiadas e status continuam valendo)", async () => {
    const d = montar();
    await tratarAgenda(
      "editar",
      pedido("editar", {
        id: ID,
        escopo: "todas",
        dados: base({
          inicio: "2026-12-02T00:00:00.000Z",
          fim: "2026-12-02T01:00:00.000Z",
          rrule: "FREQ=WEEKLY;BYDAY=TU",
        }),
      }),
      d,
    );
    expect(d.repo.deslocarExcecoes).toHaveBeenCalledWith(ID, 3600);
    const ordem = [
      vi.mocked(d.repo.deslocarExcecoes).mock.invocationCallOrder[0],
      vi.mocked(d.repo.atualizar).mock.invocationCallOrder[0],
    ];
    expect(ordem[0]).toBeLessThan(ordem[1]);
  });
  it("todas sem mudar o horário não desloca nada", async () => {
    const d = montar();
    await tratarAgenda(
      "editar",
      pedido("editar", {
        id: ID,
        escopo: "todas",
        dados: base({
          inicio: "2026-12-01T23:00:00.000Z",
          fim: "2026-12-02T00:00:00.000Z",
          rrule: "FREQ=WEEKLY;BYDAY=TU",
        }),
      }),
      d,
    );
    expect(d.repo.deslocarExcecoes).not.toHaveBeenCalled();
  });
  it("todas mantém o fim da série (UNTIL/COUNT) que o formulário não mostra", async () => {
    const d = montar({
      serie: {
        id: ID,
        creatorId: C,
        rrule: "FREQ=WEEKLY;BYDAY=TU;UNTIL=20261214",
        inicio: "2026-12-01T23:00:00.000Z",
      },
    });
    await tratarAgenda(
      "editar",
      pedido("editar", {
        id: ID,
        escopo: "todas",
        dados: base({
          titulo: "Live nova",
          rrule: "FREQ=WEEKLY;BYDAY=TU",
          inicio: "2026-12-01T23:00:00.000Z",
          fim: "2026-12-02T00:00:00.000Z",
        }),
      }),
      d,
    );
    expect(d.repo.atualizar).toHaveBeenCalledWith(
      ID,
      expect.objectContaining({ rrule: "FREQ=WEEKLY;BYDAY=TU;UNTIL=20261214" }),
    );
  });
  it("esta_e_proximas: corta a série no dia anterior (São Paulo) e cria outra igual a partir da ocorrência", async () => {
    const d = montar();
    const r = await tratarAgenda(
      "editar",
      pedido("editar", {
        id: ID,
        escopo: "esta_e_proximas",
        inicioOriginal: "2026-12-16T00:30:00.000Z",
        dados: base({
          inicio: "2026-12-16T01:00:00.000Z",
          fim: "2026-12-16T02:00:00.000Z",
          rrule: "FREQ=WEEKLY;BYDAY=TU",
          avisoMin: 15,
        }),
      }),
      d,
    );
    expect(r.status).toBe(200);
    expect(d.repo.atualizar).toHaveBeenCalledWith(ID, {
      rrule: "FREQ=WEEKLY;BYDAY=TU;UNTIL=20261214",
    });
    expect(d.repo.criar).toHaveBeenCalledWith(
      C,
      expect.objectContaining({
        avisoMin: 15,
        tipo: "treino",
        inicio: "2026-12-16T01:00:00.000Z",
      }),
    );
  });
  it("so_esta: grava só o novo horário da ocorrência", async () => {
    const d = montar();
    await tratarAgenda(
      "editar",
      pedido("editar", {
        id: ID,
        escopo: "so_esta",
        inicioOriginal: "2026-12-01T23:00:00.000Z",
        dados: base({
          inicio: "2026-12-01T21:00:00.000Z",
          fim: "2026-12-01T22:00:00.000Z",
        }),
      }),
      d,
    );
    expect(d.repo.gravarExcecao).toHaveBeenCalledWith(
      ID,
      C,
      "2026-12-01T23:00:00.000Z",
      {
        novoInicio: "2026-12-01T21:00:00.000Z",
        novoFim: "2026-12-01T22:00:00.000Z",
      },
    );
    expect(d.repo.atualizar).not.toHaveBeenCalled();
  });
  it("compromisso de outra creator ou invisível → 404", async () => {
    const r = await tratarAgenda(
      "editar",
      pedido("editar", { id: ID, escopo: "todas", dados: base() }),
      montar({ serie: null }),
    );
    expect(r.status).toBe(404);
  });
});

describe("apagar, marcar e adiar", () => {
  it("apagar todas = exclusão lógica; só esta = cancelada", async () => {
    const d = montar();
    await tratarAgenda(
      "apagar",
      pedido("apagar", { id: ID, escopo: "todas" }),
      d,
    );
    expect(d.repo.apagarLogico).toHaveBeenCalledWith(ID);
    await tratarAgenda(
      "apagar",
      pedido("apagar", {
        id: ID,
        escopo: "so_esta",
        inicioOriginal: "2026-12-08T23:00:00.000Z",
      }),
      d,
    );
    expect(d.repo.gravarExcecao).toHaveBeenCalledWith(
      ID,
      C,
      "2026-12-08T23:00:00.000Z",
      { status: "cancelado" },
    );
  });
  it("marcar aceita só os status da lista (ou null para limpar)", async () => {
    const d = montar();
    expect(
      (
        await tratarAgenda(
          "marcar",
          pedido("marcar", {
            id: ID,
            inicioOriginal: "2026-12-01T23:00:00.000Z",
            status: "aconteceu",
          }),
          d,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await tratarAgenda(
          "marcar",
          pedido("marcar", {
            id: ID,
            inicioOriginal: "2026-12-01T23:00:00.000Z",
            status: "feito",
          }),
          d,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await tratarAgenda(
          "marcar",
          pedido("marcar", {
            id: ID,
            inicioOriginal: "2026-12-01T23:00:00.000Z",
            status: null,
          }),
          d,
        )
      ).status,
    ).toBe(200);
    expect(d.repo.gravarExcecao).toHaveBeenLastCalledWith(
      ID,
      C,
      "2026-12-01T23:00:00.000Z",
      { status: null },
    );
  });
  it("adiar grava adiado com a nova data; nova data antes do fim inválida → 400", async () => {
    const d = montar();
    await tratarAgenda(
      "adiar",
      pedido("adiar", {
        id: ID,
        inicioOriginal: "2026-12-01T23:00:00.000Z",
        novoInicio: "2026-12-02T22:00:00.000Z",
        novoFim: "2026-12-02T23:00:00.000Z",
      }),
      d,
    );
    expect(d.repo.gravarExcecao).toHaveBeenCalledWith(
      ID,
      C,
      "2026-12-01T23:00:00.000Z",
      {
        status: "adiado",
        novoInicio: "2026-12-02T22:00:00.000Z",
        novoFim: "2026-12-02T23:00:00.000Z",
      },
    );
    expect(
      (
        await tratarAgenda(
          "adiar",
          pedido("adiar", {
            id: ID,
            inicioOriginal: "2026-12-01T23:00:00.000Z",
            novoInicio: "2026-12-02T22:00:00.000Z",
            novoFim: "2026-12-02T21:00:00.000Z",
          }),
          d,
        )
      ).status,
    ).toBe(400);
  });
});
