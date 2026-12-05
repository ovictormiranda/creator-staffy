// @vitest-environment node
import { describe, expect, it } from "vitest";
import { barradosDoLog, estadoDoJob } from "./estado";

const AGORA = new Date("2026-12-04T15:00:00Z");
const min = (m: number) => new Date(AGORA.getTime() - m * 60_000);

describe("estadoDoJob", () => {
  it("na fila com o Mac ligado e desligado", () => {
    expect(
      estadoDoJob({ status: "na_fila", etapa: null }, min(1), AGORA),
    ).toEqual({ rotulo: "Na fila" });
    expect(
      estadoDoJob({ status: "na_fila", etapa: null }, min(11), AGORA),
    ).toEqual({
      rotulo: "Na fila",
      detalhe:
        "O computador do Victor está desligado. A edição começa quando ele ligar.",
    });
    expect(
      estadoDoJob({ status: "na_fila", etapa: null }, null, AGORA)?.detalhe,
    ).toMatch(/desligado/);
  });
  it("editando mostra a etapa legível", () => {
    expect(
      estadoDoJob(
        { status: "processando", etapa: "transcrever" },
        min(0),
        AGORA,
      ),
    ).toEqual({ rotulo: "Editando: ouvindo o que você falou" });
    expect(
      estadoDoJob({ status: "processando", etapa: "xyz" }, min(0), AGORA),
    ).toEqual({ rotulo: "Editando" });
  });
  it("precisa de ajuda e erro", () => {
    expect(
      estadoDoJob({ status: "precisa_ajuda", etapa: null }, null, AGORA),
    ).toEqual({ rotulo: "Precisa de ajuda: o Victor foi avisado." });
    expect(
      estadoDoJob({ status: "erro", etapa: null }, null, AGORA)?.rotulo,
    ).toBe("Precisa de ajuda: o Victor foi avisado.");
  });
  it("pronto não tem rótulo (a revisão assume)", () => {
    expect(
      estadoDoJob({ status: "pronto", etapa: null }, null, AGORA),
    ).toBeNull();
  });
  it("barrados vêm do resumo publicado", () => {
    const log = [
      { etapa: "conferir" },
      { etapa: "publicado", barrados: [{ n: 3, motivo: "buraco no áudio" }] },
    ];
    expect(barradosDoLog(log)).toEqual([{ n: 3, motivo: "buraco no áudio" }]);
    expect(barradosDoLog("x")).toEqual([]);
  });
});
