// Datas no fuso da creator (São Paulo). Nunca usar toISOString() para "hoje": a data local é outra.
export const FUSO = "America/Sao_Paulo";

const fmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  weekday: "short",
  hourCycle: "h23",
});
const SEMANA: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function partesLocais(d: Date): {
  dia: string;
  hora: string;
  diaSemana: number;
} {
  const p = Object.fromEntries(
    fmt.formatToParts(d).map((x) => [x.type, x.value]),
  );
  return {
    dia: `${p.year}-${p.month}-${p.day}`,
    hora: `${p.hour}:${p.minute}`,
    diaSemana: SEMANA[p.weekday],
  };
}

export function hojeLocal(agora: Date = new Date()): string {
  return partesLocais(agora).dia;
}

const comoUtc = (dia: string, hora: string) => {
  const [a, m, d] = dia.split("-").map(Number);
  const [h, mi] = hora.split(":").map(Number);
  return Date.UTC(a, m - 1, d, h, mi);
};

/** Instante em que o relógio de São Paulo marca `dia hora` (calcula a diferença do fuso naquela data). */
export function paraUtc(dia: string, hora: string): Date {
  const alvo = comoUtc(dia, hora);
  let t = alvo;
  for (let i = 0; i < 3; i++) {
    const p = partesLocais(new Date(t));
    const diferenca = comoUtc(p.dia, p.hora) - alvo;
    if (diferenca === 0) break;
    t -= diferenca;
  }
  return new Date(t);
}

export function somarDias(dia: string, n: number): string {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Dia da semana (0 = domingo) de uma data AAAA-MM-DD, sem depender de fuso. */
export function diaDaSemana(dia: string): number {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}
