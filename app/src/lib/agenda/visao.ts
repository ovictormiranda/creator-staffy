// Período mostrado em cada visão da agenda (dia, semana de segunda a domingo, mês em semanas inteiras).
import { diaDaSemana, somarDias } from "./tempo";

const segundaDe = (d: string) => somarDias(d, -((diaDaSemana(d) + 6) % 7));
export const ehDia = (d: unknown): d is string =>
  typeof d === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  !Number.isNaN(Date.parse(d));

export function periodoDaVisao(
  visao: "dia" | "semana" | "mes",
  dia: string,
): { inicio: string; fim: string; anterior: string; proximo: string } {
  if (visao === "dia")
    return {
      inicio: dia,
      fim: dia,
      anterior: somarDias(dia, -1),
      proximo: somarDias(dia, 1),
    };
  if (visao === "semana") {
    const s = segundaDe(dia);
    return {
      inicio: s,
      fim: somarDias(s, 6),
      anterior: somarDias(dia, -7),
      proximo: somarDias(dia, 7),
    };
  }
  const [a, m] = dia.split("-").map(Number);
  const primeiro = `${a}-${String(m).padStart(2, "0")}-01`;
  const ultimo = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
  const anterior = new Date(Date.UTC(a, m - 2, 1)).toISOString().slice(0, 10);
  const proximo = new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10);
  return {
    inicio: segundaDe(primeiro),
    fim: somarDias(segundaDe(ultimo), 6),
    anterior,
    proximo,
  };
}
