// Repetição dos compromissos: subconjunto de RRULE (RFC 5545) expandido no fuso de São Paulo.
// Mantém a hora local em todas as ocorrências. Sem biblioteca externa.
import { diaDaSemana, paraUtc, partesLocais, somarDias } from "./tempo";

export type DiaRegra = "MO" | "TU" | "WE" | "TH" | "FR" | "SA" | "SU";
export type Regra = {
  freq: "DAILY" | "WEEKLY" | "MONTHLY";
  intervalo: number;
  dias?: DiaRegra[];
  ate?: string;
  vezes?: number;
};
export type StatusOcorrencia = "aconteceu" | "adiado" | "cancelado";

export interface Serie {
  id: string;
  inicio: Date;
  fim: Date;
  diaInteiro: boolean;
  rrule: string | null;
}
export interface Excecao {
  inicioOriginal: Date;
  novoInicio?: Date;
  novoFim?: Date;
  status?: StatusOcorrencia;
}
export interface Ocorrencia {
  serieId: string;
  inicioOriginal: Date;
  inicio: Date;
  fim: Date;
  status: StatusOcorrencia | null;
  movida: boolean;
}

const DIAS: DiaRegra[] = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const ORDEM_SEMANA: DiaRegra[] = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const LIMITE = 5000;

export function lerRegra(rrule: string): Regra {
  const partes = Object.fromEntries(
    rrule
      .split(";")
      .filter(Boolean)
      .map((p) => {
        const [k, v] = p.split("=");
        if (!k || v === undefined) throw new Error("regra inválida");
        return [k.toUpperCase(), v];
      }),
  );
  for (const k of Object.keys(partes))
    if (!["FREQ", "INTERVAL", "BYDAY", "UNTIL", "COUNT"].includes(k))
      throw new Error(`parte não aceita: ${k}`);
  const freq = partes.FREQ;
  if (freq !== "DAILY" && freq !== "WEEKLY" && freq !== "MONTHLY")
    throw new Error("frequência não aceita");
  const intervalo = partes.INTERVAL === undefined ? 1 : Number(partes.INTERVAL);
  if (!Number.isInteger(intervalo) || intervalo < 1 || intervalo > 99)
    throw new Error("intervalo inválido");
  const r: Regra = { freq, intervalo };
  if (partes.BYDAY !== undefined) {
    if (freq !== "WEEKLY") throw new Error("BYDAY só com WEEKLY");
    const dias = partes.BYDAY.split(",");
    if (!dias.length || dias.some((d: string) => !DIAS.includes(d as DiaRegra)))
      throw new Error("dia inválido");
    r.dias = ORDEM_SEMANA.filter((d) => dias.includes(d));
  }
  if (partes.UNTIL !== undefined && partes.COUNT !== undefined)
    throw new Error("UNTIL e COUNT juntos");
  if (partes.UNTIL !== undefined) {
    const m = /^(\d{4})(\d{2})(\d{2})(T\d{6}Z?)?$/.exec(partes.UNTIL);
    if (!m) throw new Error("UNTIL inválido");
    r.ate = `${m[1]}-${m[2]}-${m[3]}`;
  }
  if (partes.COUNT !== undefined) {
    const n = Number(partes.COUNT);
    if (!Number.isInteger(n) || n < 1 || n > 999)
      throw new Error("COUNT inválido");
    r.vezes = n;
  }
  return r;
}

export function escreverRegra(r: Regra): string {
  const p = [`FREQ=${r.freq}`];
  if (r.intervalo !== 1) p.push(`INTERVAL=${r.intervalo}`);
  if (r.dias?.length) p.push(`BYDAY=${r.dias.join(",")}`);
  if (r.ate) p.push(`UNTIL=${r.ate.replaceAll("-", "")}`);
  if (r.vezes) p.push(`COUNT=${r.vezes}`);
  return p.join(";");
}

/** "Este e os próximos": a série antiga termina no dia anterior (COUNT vira UNTIL). */
export function cortarSerie(rrule: string, antesDe: string): string {
  const r = lerRegra(rrule);
  delete r.vezes;
  r.ate = somarDias(antesDe, -1);
  return escreverRegra(r);
}

/** Datas locais (AAAA-MM-DD) das ocorrências, em ordem, até `ateDia` (inclusive). */
function datasLocais(r: Regra, inicioDia: string, ateDia: string): string[] {
  const fimDia = r.ate && r.ate < ateDia ? r.ate : ateDia;
  const out: string[] = [];
  const cabe = (d: string) =>
    d >= inicioDia && d <= fimDia && (!r.vezes || out.length < r.vezes);
  if (r.freq === "DAILY") {
    for (
      let d = inicioDia, i = 0;
      d <= fimDia && i < LIMITE;
      d = somarDias(inicioDia, ++i * r.intervalo)
    )
      if (cabe(d)) out.push(d);
  } else if (r.freq === "WEEKLY") {
    const dias = r.dias?.length ? r.dias : [DIAS[diaDaSemana(inicioDia)]];
    const segunda = somarDias(inicioDia, -((diaDaSemana(inicioDia) + 6) % 7));
    for (
      let s = segunda, i = 0;
      s <= fimDia && i < LIMITE;
      s = somarDias(segunda, ++i * 7 * r.intervalo)
    ) {
      for (const dd of dias) {
        const d = somarDias(s, ORDEM_SEMANA.indexOf(dd));
        if (cabe(d)) out.push(d);
      }
    }
  } else {
    const [a, m, dia] = inicioDia.split("-").map(Number);
    for (let i = 0; i < LIMITE; i++) {
      const total = m - 1 + i * r.intervalo;
      const ano = a + Math.floor(total / 12);
      const mes = (total % 12) + 1;
      const primeiro = `${ano}-${String(mes).padStart(2, "0")}-01`;
      if (primeiro > fimDia) break;
      const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
      if (dia > ultimo) continue;
      const d = `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
      if (cabe(d)) out.push(d);
    }
  }
  return out;
}

/** Ocorrências da série que tocam a janela [de, ate), com as exceções aplicadas. */
export function expandir(
  s: Serie,
  excecoes: Excecao[],
  de: Date,
  ate: Date,
): Ocorrencia[] {
  const duracao = s.fim.getTime() - s.inicio.getTime();
  const { dia: diaInicio, hora } = partesLocais(s.inicio);
  const ateDia = partesLocais(ate).dia;
  const inicios = s.rrule
    ? datasLocais(lerRegra(s.rrule), diaInicio, ateDia).map((d) =>
        paraUtc(d, s.diaInteiro ? "00:00" : hora),
      )
    : [s.inicio];
  const porInicio = new Map(
    excecoes.map((e) => [e.inicioOriginal.getTime(), e]),
  );
  const out: Ocorrencia[] = [];
  const toca = (i: Date, f: Date) => i < ate && f > de;
  for (const inicio of inicios) {
    const e = porInicio.get(inicio.getTime());
    const fim = new Date(inicio.getTime() + duracao);
    if (e?.novoInicio && e.novoFim) {
      // Movida: no lugar original só aparece se foi adiada (riscada); a nova data sai no laço abaixo.
      if (e.status === "adiado" && toca(inicio, fim))
        out.push({
          serieId: s.id,
          inicioOriginal: inicio,
          inicio,
          fim,
          status: "adiado",
          movida: false,
        });
    } else if (toca(inicio, fim)) {
      out.push({
        serieId: s.id,
        inicioOriginal: inicio,
        inicio,
        fim,
        status: e?.status ?? null,
        movida: false,
      });
    }
  }
  // Novas datas das ocorrências movidas, mesmo quando a original fica fora da janela.
  for (const e of excecoes) {
    if (!e.novoInicio || !e.novoFim || !toca(e.novoInicio, e.novoFim)) continue;
    const nova = porInicio.get(e.novoInicio.getTime());
    const status =
      e.status === "adiado"
        ? nova && !nova.novoInicio
          ? (nova.status ?? null)
          : null
        : (e.status ?? null);
    out.push({
      serieId: s.id,
      inicioOriginal: e.inicioOriginal,
      inicio: e.novoInicio,
      fim: e.novoFim,
      status,
      movida: true,
    });
  }
  return out.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
}
