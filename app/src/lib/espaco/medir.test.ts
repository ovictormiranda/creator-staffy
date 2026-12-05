// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { avisarEspaco, medirEspaco, type DepsEspacoRotina } from "./medir";

const GB = 1024 ** 3;
const AGORA = new Date("2026-12-10T12:00:00Z");
const DIA = 86_400_000;

function montar(o: Partial<DepsEspacoRotina> = {}) {
  const deps: DepsEspacoRotina = {
    listar: vi.fn(async () => [
      {
        chave: "c/aaaaaaaa-0000-4000-8000-00000000000a/raw/s/1.mov",
        bytes: 4 * GB,
      },
      {
        chave: "c/aaaaaaaa-0000-4000-8000-00000000000a/final/s/1.mp4",
        bytes: 1 * GB,
      },
      {
        chave: "c/bbbbbbbb-0000-4000-8000-00000000000b/raw/s/2.mov",
        bytes: 4 * GB,
      },
      { chave: "outro/x", bytes: 10 },
      { chave: "c/lixo/y", bytes: 0 },
    ]),
    gravar: vi.fn(async () => {}),
    donas: vi.fn(async () => [
      { creatorId: "a", userId: "ua", avisoEm: null, bytes: 4 * GB },
      {
        creatorId: "b",
        userId: "ub",
        avisoEm: new Date(AGORA.getTime() - 3 * DIA),
        bytes: 4 * GB,
      },
    ]),
    marcarAviso: vi.fn(async () => {}),
    inscricoes: vi.fn(async () => [{ endpoint: "e", p256dh: "p", auth: "k" }]),
    enviar: vi.fn(async () => 201),
    desativar: vi.fn(async () => {}),
    limiteBytes: 10 * GB,
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    ...o,
  };
  return deps;
}

describe("medir o espaço", () => {
  it("soma o total e por creator, e grava as linhas", async () => {
    const d = montar();
    const r = await medirEspaco(d, AGORA);
    expect(r.total).toBe(9 * GB + 10);
    expect(r.porCreator).toEqual({
      "aaaaaaaa-0000-4000-8000-00000000000a": 5 * GB,
      "bbbbbbbb-0000-4000-8000-00000000000b": 4 * GB,
    });
    expect(d.listar).toHaveBeenCalledWith("");
    expect(d.gravar).toHaveBeenCalledWith(
      [
        { creatorId: null, bytes: 9 * GB + 10 },
        { creatorId: "aaaaaaaa-0000-4000-8000-00000000000a", bytes: 5 * GB },
        { creatorId: "bbbbbbbb-0000-4000-8000-00000000000b", bytes: 4 * GB },
      ],
      AGORA,
    );
  });
});

describe("aviso de espaço", () => {
  it("abaixo de 80% não avisa ninguém", async () => {
    const d = montar();
    expect(await avisarEspaco(d, AGORA, 8 * GB)).toBe(0);
    expect(d.donas).not.toHaveBeenCalled();
  });

  it("acima de 80% avisa a dona, no máximo uma vez por semana", async () => {
    const d = montar();
    expect(await avisarEspaco(d, AGORA, 8.5 * GB)).toBe(1);
    expect(d.marcarAviso).toHaveBeenCalledWith("a", AGORA);
    expect(d.marcarAviso).not.toHaveBeenCalledWith("b", expect.anything());
    expect(d.inscricoes).toHaveBeenCalledWith("ua");
    expect(d.enviar).toHaveBeenCalledWith(
      { endpoint: "e", p256dh: "p", auth: "k" },
      {
        titulo: "Seu espaço está quase cheio",
        corpo: "Libere os vídeos brutos que já foram editados.",
        url: "/app/espaco",
      },
    );
  });

  it("inscrição vencida é desativada", async () => {
    const d = montar({ enviar: vi.fn(async () => 410) });
    await avisarEspaco(d, AGORA, 9 * GB);
    expect(d.desativar).toHaveBeenCalledWith("e");
  });
});
