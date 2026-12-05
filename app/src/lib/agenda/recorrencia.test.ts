// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  cortarSerie,
  escreverRegra,
  expandir,
  lerRegra,
  type Serie,
} from "./recorrencia";
import { paraUtc, partesLocais } from "./tempo";

const serie = (
  dia: string,
  ini: string,
  fimH: string,
  rrule: string | null,
  extra: Partial<Serie> = {},
): Serie => ({
  id: "s1",
  inicio: paraUtc(dia, ini),
  fim: paraUtc(dia, fimH),
  diaInteiro: false,
  rrule,
  ...extra,
});
const local = (d: Date) => {
  const p = partesLocais(d);
  return `${p.dia} ${p.hora}`;
};
const janela = (de: string, ate: string) =>
  [paraUtc(de, "00:00"), paraUtc(ate, "23:59")] as const;

describe("lerRegra / escreverRegra", () => {
  it("ida e volta no formato canônico", () => {
    for (const x of [
      "FREQ=DAILY",
      "FREQ=DAILY;INTERVAL=2",
      "FREQ=WEEKLY;BYDAY=TU,TH",
      "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO;UNTIL=20261231",
      "FREQ=MONTHLY;COUNT=3",
    ]) {
      expect(escreverRegra(lerRegra(x))).toBe(x);
    }
  });
  it("recusa o que está fora do subconjunto", () => {
    for (const x of [
      "FREQ=YEARLY",
      "FREQ=WEEKLY;BYSETPOS=1",
      "FREQ=DAILY;INTERVAL=0",
      "FREQ=WEEKLY;BYDAY=XX",
      "",
      "FREQ=DAILY;COUNT=2;UNTIL=20261231",
    ]) {
      expect(() => lerRegra(x)).toThrow();
    }
  });
});

describe("expandir", () => {
  it("toda terça e quinta às 07:00 por duas semanas", () => {
    const s = serie("2026-12-01", "07:00", "08:00", "FREQ=WEEKLY;BYDAY=TU,TH");
    const oc = expandir(s, [], ...janela("2026-11-30", "2026-12-13"));
    expect(oc.map((o) => local(o.inicio))).toEqual([
      "2026-12-01 07:00",
      "2026-12-03 07:00",
      "2026-12-08 07:00",
      "2026-12-10 07:00",
    ]);
    expect(
      oc.every((o) => o.fim.getTime() - o.inicio.getTime() === 3600_000),
    ).toBe(true);
  });

  it("segunda às 23:30 local continua na segunda (não vira terça em UTC)", () => {
    const s = serie("2026-11-30", "23:30", "23:59", "FREQ=WEEKLY");
    const oc = expandir(s, [], ...janela("2026-11-30", "2026-12-14"));
    expect(oc.map((o) => local(o.inicio))).toEqual([
      "2026-11-30 23:30",
      "2026-12-07 23:30",
      "2026-12-14 23:30",
    ]);
    expect(oc.map((o) => partesLocais(o.inicio).diaSemana)).toEqual([1, 1, 1]);
  });

  it("todo dia 31 pula os meses sem 31", () => {
    const s = serie("2027-01-31", "10:00", "11:00", "FREQ=MONTHLY");
    const oc = expandir(s, [], ...janela("2027-01-01", "2027-05-31"));
    expect(oc.map((o) => local(o.inicio))).toEqual([
      "2027-01-31 10:00",
      "2027-03-31 10:00",
      "2027-05-31 10:00",
    ]);
  });

  it("COUNT conta desde o início mesmo fora da janela; UNTIL é inclusivo", () => {
    const s = serie("2026-12-01", "09:00", "10:00", "FREQ=DAILY;COUNT=3");
    expect(
      expandir(s, [], ...janela("2026-12-02", "2026-12-31")).map((o) =>
        local(o.inicio),
      ),
    ).toEqual(["2026-12-02 09:00", "2026-12-03 09:00"]);
    const u = serie(
      "2026-12-01",
      "09:00",
      "10:00",
      "FREQ=DAILY;UNTIL=20261203",
    );
    expect(expandir(u, [], ...janela("2026-12-01", "2026-12-31"))).toHaveLength(
      3,
    );
  });

  it("dia inteiro e não repetido", () => {
    const s = serie("2026-12-05", "00:00", "00:00", null, {
      diaInteiro: true,
      fim: paraUtc("2026-12-06", "00:00"),
    });
    const oc = expandir(s, [], ...janela("2026-12-01", "2026-12-31"));
    expect(oc).toHaveLength(1);
    expect(local(oc[0].inicio)).toBe("2026-12-05 00:00");
  });

  it("exceções: cancelada fica com status; adiada aparece no lugar original e na nova data", () => {
    const s = serie("2026-12-01", "20:00", "21:00", "FREQ=WEEKLY");
    const o2 = paraUtc("2026-12-08", "20:00");
    const novo = paraUtc("2026-12-09", "19:00");
    const oc = expandir(
      s,
      [
        { inicioOriginal: paraUtc("2026-12-01", "20:00"), status: "cancelado" },
        {
          inicioOriginal: o2,
          status: "adiado",
          novoInicio: novo,
          novoFim: paraUtc("2026-12-09", "20:00"),
        },
        { inicioOriginal: novo, status: "aconteceu" },
      ],
      ...janela("2026-12-01", "2026-12-10"),
    );
    expect(oc.map((o) => [local(o.inicio), o.status, o.movida])).toEqual([
      ["2026-12-01 20:00", "cancelado", false],
      ["2026-12-08 20:00", "adiado", false],
      ["2026-12-09 19:00", "aconteceu", true],
    ]);
    expect(oc[2].inicioOriginal.getTime()).toBe(o2.getTime());
  });

  it("mudança só desta ocorrência (sem adiar) troca o horário sem deixar a original", () => {
    const s = serie("2026-12-01", "20:00", "21:00", "FREQ=WEEKLY");
    const oc = expandir(
      s,
      [
        {
          inicioOriginal: paraUtc("2026-12-01", "20:00"),
          novoInicio: paraUtc("2026-12-01", "18:00"),
          novoFim: paraUtc("2026-12-01", "19:00"),
        },
      ],
      ...janela("2026-12-01", "2026-12-02"),
    );
    expect(oc.map((o) => [local(o.inicio), o.movida])).toEqual([
      ["2026-12-01 18:00", true],
    ]);
  });
});

describe("cortarSerie", () => {
  it("termina no dia anterior e troca COUNT por UNTIL", () => {
    expect(cortarSerie("FREQ=WEEKLY;BYDAY=TU", "2026-12-15")).toBe(
      "FREQ=WEEKLY;BYDAY=TU;UNTIL=20261214",
    );
    expect(cortarSerie("FREQ=DAILY;COUNT=10", "2026-12-03")).toBe(
      "FREQ=DAILY;UNTIL=20261202",
    );
  });
});

describe("ocorrências movidas para fora da janela da original", () => {
  it("compromisso único adiado de segunda para quarta aparece na quarta", () => {
    const s = serie("2026-11-30", "10:00", "11:00", null);
    const oc = expandir(
      s,
      [
        {
          inicioOriginal: paraUtc("2026-11-30", "10:00"),
          status: "adiado",
          novoInicio: paraUtc("2026-12-02", "15:00"),
          novoFim: paraUtc("2026-12-02", "16:00"),
        },
      ],
      ...janela("2026-12-02", "2026-12-02"),
    );
    expect(oc.map((o) => [local(o.inicio), o.movida])).toEqual([
      ["2026-12-02 15:00", true],
    ]);
  });
  it("ocorrência da semana que vem antecipada para esta semana aparece nesta semana", () => {
    const s = serie("2026-11-24", "20:00", "21:00", "FREQ=WEEKLY");
    const oc = expandir(
      s,
      [
        {
          inicioOriginal: paraUtc("2026-12-08", "20:00"),
          novoInicio: paraUtc("2026-12-03", "20:00"),
          novoFim: paraUtc("2026-12-03", "21:00"),
        },
      ],
      ...janela("2026-11-30", "2026-12-06"),
    );
    expect(oc.map((o) => [local(o.inicio), o.movida])).toEqual([
      ["2026-12-01 20:00", false],
      ["2026-12-03 20:00", true],
    ]);
  });
});
