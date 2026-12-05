// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ETAPAS, progressoDoJob } from "./estado";

const AGORA = new Date("2026-12-04T15:00:00Z");
const min = (m: number) => new Date(AGORA.getTime() - m * 60_000).toISOString();

describe("progressoDoJob", () => {
  it("editando: porcentagem, etapas e detalhe da atual", () => {
    const v = progressoDoJob(
      {
        status: "processando",
        etapa: "montar",
        progresso: {
          etapa: "montar",
          feito: 12,
          total: 28,
          pct: 45.4,
          previsto_s: 1140,
        },
        iniciadoEm: min(7),
      },
      AGORA,
      AGORA,
    )!;
    expect(v.titulo).toBe("Editando seus vídeos");
    expect(v.pct).toBe(45);
    expect(v.decorridoMin).toBe(7);
    expect(v.etapas.map((e) => e.estado)).toEqual([
      "feita",
      "feita",
      "feita",
      "atual",
      "por_vir",
      "por_vir",
      "por_vir",
    ]);
    expect(v.etapas[3]).toEqual({
      rotulo: "Editando os vídeos",
      estado: "atual",
      detalhe: "12 de 28",
    });
    expect(v.linhas[0]).toBe(
      "Leva uns 19 minutos. Pode fechar o app: avisamos no iPhone quando ficar pronto.",
    );
  });
  it("sem progresso ainda mostra 1% na primeira etapa", () => {
    const v = progressoDoJob(
      { status: "processando", etapa: null },
      AGORA,
      AGORA,
    )!;
    expect(v.pct).toBe(1);
    expect(v.etapas[0].estado).toBe("atual");
  });
  it("na fila: começa em instantes, Mac desligado, ou nova tentativa", () => {
    expect(
      progressoDoJob({ status: "na_fila", etapa: null }, AGORA, AGORA)!.linhas,
    ).toEqual(["Começa em instantes."]);
    expect(
      progressoDoJob({ status: "na_fila", etapa: null }, null, AGORA)!
        .linhas[0],
    ).toMatch(/computador do Victor ligar/);
    const t = progressoDoJob(
      {
        status: "na_fila",
        etapa: null,
        proximaEm: new Date(AGORA.getTime() + 120_000).toISOString(),
      },
      AGORA,
      AGORA,
    )!;
    expect(t.linhas[0]).toMatch(/^Tentando de novo em 2 min/);
    expect(t.tom).toBe("normal");
  });
  it("precisa de ajuda: não precisa enviar de novo; vídeos que passaram", () => {
    const v = progressoDoJob(
      { status: "precisa_ajuda", etapa: null, prontos: 3 },
      null,
      AGORA,
    )!;
    expect(v.tom).toBe("ajuda");
    expect(v.linhas).toEqual([
      "Algo travou na edição. O Victor já foi avisado e resolve. Não precisa enviar de novo.",
      "3 vídeos já estão prontos para revisar.",
    ]);
  });
  it("pronto não aparece", () => {
    expect(
      progressoDoJob({ status: "pronto", etapa: null }, null, AGORA),
    ).toBeNull();
  });
});

describe("etapas do 08c", () => {
  it("revisar e agente têm nome e entram nas etapas da barra", () => {
    expect(ETAPAS.revisar).toBe("revisando os cortes");
    expect(ETAPAS.agente).toBe("editando com a IA");
    const v = progressoDoJob(
      {
        status: "processando",
        etapa: "agente",
        progresso: { etapa: "agente", pct: 40 },
        iniciadoEm: min(5),
      },
      AGORA,
      AGORA,
    );
    expect(v?.etapas.find((e) => e.estado === "atual")?.rotulo).toBe(
      "Editando os vídeos",
    );
  });
});
