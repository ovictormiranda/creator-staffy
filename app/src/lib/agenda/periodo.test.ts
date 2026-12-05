// @vitest-environment node
import { describe, expect, it } from "vitest";
import { montarPeriodo, resumoSemana, type SerieAgenda } from "./periodo";
import { paraUtc } from "./tempo";

const P = "p-uuid";
const serie = (extra: Partial<SerieAgenda> = {}): SerieAgenda => ({
  id: "s1",
  tipo: "gravacao",
  titulo: "Gravar vestido",
  produtoId: P,
  sessaoId: null,
  visibilidade: "equipe",
  avisoMin: null,
  inicio: paraUtc("2026-12-02", "09:30"),
  fim: paraUtc("2026-12-02", "11:00"),
  diaInteiro: false,
  rrule: null,
  ...extra,
});
const base = {
  produtos: [{ id: P, legadoId: "vestido-longo-azul" }],
  sessoes: [] as { id: string; legadoId: string | null; status: string }[],
};

describe("montarPeriodo", () => {
  it("item antigo com sessão gravada é feito; com sessão em preparo, não", () => {
    const legado = [
      {
        dia: "2026-12-01",
        itens: [
          {
            id: "i1",
            pid: "vestido-longo-azul",
            nome: "Vestido",
            sessoes: ["sA"],
          },
          { id: "i2", pid: "outro", nome: "Blusa", sessoes: ["sB"] },
        ],
      },
    ];
    const sessoes = [
      { id: "A", legadoId: "sA", status: "gravado" },
      { id: "B", legadoId: "sB", status: "preparando" },
    ];
    const it_ = montarPeriodo({
      series: [],
      excecoes: [],
      legado,
      ...base,
      sessoes,
      de: "2026-12-01",
      ate: "2026-12-01",
    });
    expect(it_.map((x) => [x.titulo, x.origem, x.inicio, x.feita])).toEqual([
      ["Vestido", "legado", null, true],
      ["Blusa", "legado", null, false],
    ]);
  });

  it("item antigo removido não aparece", () => {
    const legado = [
      {
        dia: "2026-12-01",
        itens: [{ id: "i1", pid: "x", nome: "X", removido: true, sessoes: [] }],
      },
    ];
    expect(
      montarPeriodo({
        series: [],
        excecoes: [],
        legado,
        ...base,
        de: "2026-12-01",
        ate: "2026-12-01",
      }),
    ).toEqual([]);
  });

  it("gravação nova do mesmo produto no mesmo dia esconde o item antigo (aparece e conta uma vez)", () => {
    const legado = [
      {
        dia: "2026-12-02",
        itens: [
          { id: "i1", pid: "vestido-longo-azul", nome: "Vestido", sessoes: [] },
        ],
      },
    ];
    const it_ = montarPeriodo({
      series: [serie()],
      excecoes: [],
      legado,
      ...base,
      de: "2026-12-02",
      ate: "2026-12-02",
    });
    expect(it_).toHaveLength(1);
    expect(it_[0].origem).toBe("compromisso");
    expect(
      resumoSemana(it_, "2026-11-30").find((d) => d.dia === "2026-12-02"),
    ).toEqual({ dia: "2026-12-02", programadas: 1, feitas: 0 });
  });

  it("gravação feita: marcada como aconteceu ou sessão ligada em bruto adiante", () => {
    const s1 = serie();
    const s2 = serie({
      id: "s2",
      sessaoId: "S2",
      inicio: paraUtc("2026-12-03", "09:00"),
      fim: paraUtc("2026-12-03", "10:00"),
    });
    const it_ = montarPeriodo({
      series: [s1, s2],
      excecoes: [
        { serieId: "s1", inicioOriginal: s1.inicio, status: "aconteceu" },
      ],
      legado: [],
      produtos: base.produtos,
      sessoes: [{ id: "S2", legadoId: null, status: "bruto" }],
      de: "2026-12-01",
      ate: "2026-12-07",
    });
    expect(it_.map((x) => x.feita)).toEqual([true, true]);
  });

  it("sessão da gravação: na série simples vem da série; na semanal, de cada ocorrência", () => {
    const simples = serie({ sessaoId: "S1" });
    const semanal = serie({
      id: "w",
      rrule: "FREQ=WEEKLY;BYDAY=WE",
      inicio: paraUtc("2026-12-02", "15:00"),
      fim: paraUtc("2026-12-02", "16:00"),
    });
    const it_ = montarPeriodo({
      series: [simples, semanal],
      excecoes: [
        {
          serieId: "w",
          inicioOriginal: paraUtc("2026-12-09", "15:00"),
          sessaoId: "W2",
        },
      ],
      legado: [],
      produtos: base.produtos,
      sessoes: [{ id: "W2", legadoId: null, status: "gravado" }],
      de: "2026-12-01",
      ate: "2026-12-10",
    });
    expect(it_.map((x) => x.sessaoStatus)).toEqual([null, null, "gravado"]);
    expect(it_.map((x) => [x.serieId, x.dia, x.sessaoId, x.feita])).toEqual([
      ["s1", "2026-12-02", "S1", false],
      ["w", "2026-12-02", null, false],
      ["w", "2026-12-09", "W2", true],
    ]);
  });

  it("ordem: sem horário primeiro, depois pelo início; cancelada não conta como programada", () => {
    const live = serie({
      id: "l",
      tipo: "live",
      titulo: "Live",
      produtoId: null,
      inicio: paraUtc("2026-12-02", "20:00"),
      fim: paraUtc("2026-12-02", "21:00"),
    });
    const g = serie();
    const legado = [
      {
        dia: "2026-12-02",
        itens: [{ id: "i9", pid: "outro", nome: "Pijama", sessoes: [] }],
      },
    ];
    const it_ = montarPeriodo({
      series: [live, g],
      excecoes: [
        { serieId: "s1", inicioOriginal: g.inicio, status: "cancelado" },
      ],
      legado,
      ...base,
      de: "2026-12-02",
      ate: "2026-12-02",
    });
    expect(it_.map((x) => x.titulo)).toEqual([
      "Pijama",
      "Gravar vestido",
      "Live",
    ]);
    expect(resumoSemana(it_, "2026-11-30")[2]).toEqual({
      dia: "2026-12-02",
      programadas: 1,
      feitas: 0,
    });
  });

  it("resumoSemana devolve os 7 dias de segunda a domingo", () => {
    expect(resumoSemana([], "2026-11-30").map((d) => d.dia)).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
  });
});
