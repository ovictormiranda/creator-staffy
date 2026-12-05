// @vitest-environment node
import { describe, expect, it } from "vitest";
import { dobrar, gerarIcs, type SerieIcs } from "./ics";
import { paraUtc } from "./tempo";

const s = (extra: Partial<SerieIcs> = {}): SerieIcs => ({
  id: "s1",
  titulo: "Live",
  inicio: paraUtc("2026-12-01", "20:00"),
  fim: paraUtc("2026-12-01", "21:00"),
  diaInteiro: false,
  rrule: null,
  observacao: null,
  ...extra,
});
const AGORA = new Date("2026-12-02T12:00:00Z");
const linhas = (ics: string) => ics.replace(/\r\n /g, "").split("\r\n");

describe("gerarIcs", () => {
  it("calendário com fuso de São Paulo, CRLF e sem alarmes", () => {
    const ics = gerarIcs([s()], [], "Agenda da Vanessa", AGORA);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("BEGIN:VTIMEZONE\r\nTZID:America/Sao_Paulo");
    expect(ics).not.toContain("VALARM");
    const l = linhas(ics);
    expect(l).toContain("DTSTART;TZID=America/Sao_Paulo:20261201T200000");
    expect(l).toContain("DTEND;TZID=America/Sao_Paulo:20261201T210000");
    expect(l).toContain("UID:s1@creatorstaffy.com.br");
  });
  it("escapa vírgula, ponto e vírgula e quebra de linha; mantém acentos", () => {
    const l = linhas(
      gerarIcs(
        [
          s({
            titulo: "Gravar blusa, saia; e vestido",
            observacao: "linha 1\nlinha 2",
          }),
        ],
        [],
        "A",
        AGORA,
      ),
    );
    expect(l).toContain("SUMMARY:Gravar blusa\\, saia\\; e vestido");
    expect(l).toContain("DESCRIPTION:linha 1\\nlinha 2");
  });
  it("dobra linhas longas em 75 octetos sem quebrar caracteres", () => {
    const longa = "SUMMARY:" + "ação ".repeat(40);
    const dobrada = dobrar(longa);
    for (const parte of dobrada.split("\r\n"))
      expect(Buffer.byteLength(parte, "utf8")).toBeLessThanOrEqual(75);
    expect(dobrada.replace(/\r\n /g, "")).toBe(longa);
  });
  it("série: RRULE com UNTIL em UTC; cancelada vira EXDATE; movida vira RECURRENCE-ID", () => {
    const serie = s({ rrule: "FREQ=WEEKLY;BYDAY=TU;UNTIL=20261231" });
    const ics = gerarIcs(
      [serie],
      [
        {
          serieId: "s1",
          inicioOriginal: paraUtc("2026-12-08", "20:00"),
          status: "cancelado",
        },
        {
          serieId: "s1",
          inicioOriginal: paraUtc("2026-12-15", "20:00"),
          status: "adiado",
          novoInicio: paraUtc("2026-12-16", "19:00"),
          novoFim: paraUtc("2026-12-16", "20:00"),
        },
      ],
      "A",
      AGORA,
    );
    const l = linhas(ics);
    expect(l).toContain(
      "RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20260101T025959Z".replace(
        "20260101",
        "20270101",
      ),
    );
    expect(l).toContain("EXDATE;TZID=America/Sao_Paulo:20261208T200000");
    expect(l).toContain("RECURRENCE-ID;TZID=America/Sao_Paulo:20261215T200000");
    expect(l).toContain("DTSTART;TZID=America/Sao_Paulo:20261216T190000");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });
  it("ocorrência movida e depois cancelada sai com STATUS:CANCELLED", () => {
    const serie = s({ rrule: "FREQ=WEEKLY" });
    const novo = paraUtc("2026-12-09", "19:00");
    const ics = gerarIcs(
      [serie],
      [
        {
          serieId: "s1",
          inicioOriginal: paraUtc("2026-12-08", "20:00"),
          status: "adiado",
          novoInicio: novo,
          novoFim: paraUtc("2026-12-09", "20:00"),
        },
        { serieId: "s1", inicioOriginal: novo, status: "cancelado" },
      ],
      "A",
      AGORA,
    );
    const override = ics.split("BEGIN:VEVENT")[2];
    expect(override).toContain(
      "RECURRENCE-ID;TZID=America/Sao_Paulo:20261208T200000",
    );
    expect(override).toContain("STATUS:CANCELLED");
    expect(ics).not.toContain("EXDATE;TZID=America/Sao_Paulo:20261209T190000");
  });
  it("compromisso único adiado e depois cancelado também sai cancelado", () => {
    const novo = paraUtc("2026-12-03", "20:00");
    const l = linhas(
      gerarIcs(
        [s()],
        [
          {
            serieId: "s1",
            inicioOriginal: paraUtc("2026-12-01", "20:00"),
            status: "adiado",
            novoInicio: novo,
            novoFim: paraUtc("2026-12-03", "21:00"),
          },
          { serieId: "s1", inicioOriginal: novo, status: "cancelado" },
        ],
        "A",
        AGORA,
      ),
    );
    expect(l).toContain("DTSTART;TZID=America/Sao_Paulo:20261203T200000");
    expect(l).toContain("STATUS:CANCELLED");
  });
  it("dia inteiro usa VALUE=DATE", () => {
    const l = linhas(
      gerarIcs(
        [
          s({
            diaInteiro: true,
            inicio: paraUtc("2026-12-05", "00:00"),
            fim: paraUtc("2026-12-06", "00:00"),
          }),
        ],
        [],
        "A",
        AGORA,
      ),
    );
    expect(l).toContain("DTSTART;VALUE=DATE:20261205");
    expect(l).toContain("DTEND;VALUE=DATE:20261206");
  });
  it("compromisso único cancelado sai com STATUS:CANCELLED", () => {
    const l = linhas(
      gerarIcs(
        [s()],
        [
          {
            serieId: "s1",
            inicioOriginal: paraUtc("2026-12-01", "20:00"),
            status: "cancelado",
          },
        ],
        "A",
        AGORA,
      ),
    );
    expect(l).toContain("STATUS:CANCELLED");
  });
});
