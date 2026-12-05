// Link de assinatura (.ics, RFC 5545) da agenda: só de ida, sem alarmes (os avisos vêm do app).
import { lerRegra, escreverRegra, type Excecao } from "./recorrencia";
import { FUSO, paraUtc, partesLocais } from "./tempo";

export interface SerieIcs {
  id: string;
  titulo: string;
  inicio: Date;
  fim: Date;
  diaInteiro: boolean;
  rrule: string | null;
  observacao: string | null;
}
export type ExcecaoIcs = Excecao & { serieId: string };

const CRLF = "\r\n";
const escapar = (t: string) =>
  t
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
const utc = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
const local = (d: Date) => {
  const p = partesLocais(d);
  return `${p.dia.replaceAll("-", "")}T${p.hora.replace(":", "")}00`;
};
const data = (d: Date) => partesLocais(d).dia.replaceAll("-", "");

/** Dobra a linha em partes de até 75 octetos (UTF-8), sem cortar um caractere ao meio. */
export function dobrar(linha: string): string {
  const partes: string[] = [];
  let atual = "";
  let bytes = 0;
  for (const ch of linha) {
    const b = Buffer.byteLength(ch, "utf8");
    const limite = partes.length === 0 ? 75 : 74;
    if (bytes + b > limite) {
      partes.push(atual);
      atual = "";
      bytes = 0;
    }
    atual += ch;
    bytes += b;
  }
  partes.push(atual);
  return partes.join(`${CRLF} `);
}

function quando(campo: string, d: Date, diaInteiro: boolean): string {
  return diaInteiro
    ? `${campo};VALUE=DATE:${data(d)}`
    : `${campo};TZID=${FUSO}:${local(d)}`;
}

/** RRULE com UNTIL convertido para o fim do dia local, em UTC (exigido com DTSTART com fuso). */
function regraIcs(rrule: string, diaInteiro: boolean): string {
  const r = lerRegra(rrule);
  if (!r.ate) return escreverRegra(r);
  const ate = r.ate;
  delete r.ate;
  const base = escreverRegra(r);
  const until = diaInteiro
    ? ate.replaceAll("-", "")
    : utc(new Date(paraUtc(ate, "23:59").getTime() + 59_000));
  return `${base};UNTIL=${until}`;
}

export function gerarIcs(
  series: SerieIcs[],
  excecoes: ExcecaoIcs[],
  nome: string,
  agora: Date,
): string {
  const l: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Creator Staffy//Agenda//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapar(nome)}`,
    `X-WR-TIMEZONE:${FUSO}`,
    "BEGIN:VTIMEZONE",
    `TZID:${FUSO}`,
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:-0300",
    "TZOFFSETTO:-0300",
    "TZNAME:-03",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];
  const evento = (s: SerieIcs, inicio: Date, fim: Date, extra: string[]) => {
    l.push(
      "BEGIN:VEVENT",
      `UID:${s.id}@creatorstaffy.com.br`,
      `DTSTAMP:${utc(agora)}`,
      quando("DTSTART", inicio, s.diaInteiro),
      quando("DTEND", fim, s.diaInteiro),
      `SUMMARY:${escapar(s.titulo)}`,
    );
    if (s.observacao) l.push(`DESCRIPTION:${escapar(s.observacao)}`);
    l.push(...extra, "END:VEVENT");
  };
  for (const s of series) {
    const exc = excecoes.filter((e) => e.serieId === s.id);
    if (!s.rrule) {
      const e = exc.find(
        (x) => x.inicioOriginal.getTime() === s.inicio.getTime(),
      );
      const movida = e?.novoInicio && e.novoFim;
      const naNova = movida
        ? exc.find(
            (x) =>
              !x.novoInicio &&
              x.inicioOriginal.getTime() === e.novoInicio!.getTime(),
          )?.status
        : undefined;
      const cancelado = e?.status === "cancelado" || naNova === "cancelado";
      evento(
        s,
        movida ? e.novoInicio! : s.inicio,
        movida ? e.novoFim! : s.fim,
        cancelado ? ["STATUS:CANCELLED"] : [],
      );
      continue;
    }
    const novasDatas = new Set(
      exc.filter((e) => e.novoInicio).map((e) => e.novoInicio!.getTime()),
    );
    const statusDaNova = (d: Date) =>
      exc.find(
        (e) => !e.novoInicio && e.inicioOriginal.getTime() === d.getTime(),
      )?.status;
    const canceladas = exc
      .filter(
        (e) =>
          e.status === "cancelado" &&
          !e.novoInicio &&
          !novasDatas.has(e.inicioOriginal.getTime()),
      )
      .map((e) => quando("EXDATE", e.inicioOriginal, s.diaInteiro));
    evento(s, s.inicio, s.fim, [
      `RRULE:${regraIcs(s.rrule, s.diaInteiro)}`,
      ...canceladas,
    ]);
    for (const e of exc.filter((x) => x.novoInicio && x.novoFim)) {
      const cancelada =
        e.status === "cancelado" ||
        (e.status === "adiado" && statusDaNova(e.novoInicio!) === "cancelado");
      evento(s, e.novoInicio!, e.novoFim!, [
        quando("RECURRENCE-ID", e.inicioOriginal, s.diaInteiro),
        ...(cancelada ? ["STATUS:CANCELLED"] : []),
      ]);
    }
  }
  l.push("END:VCALENDAR");
  return l.map(dobrar).join(CRLF) + CRLF;
}
