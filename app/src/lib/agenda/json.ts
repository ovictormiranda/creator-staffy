// Formato dos itens da agenda que vai do servidor para a tela (datas em ISO).
import type { ItemAgenda } from "./periodo";

export interface ItemJson extends Omit<
  ItemAgenda,
  "inicio" | "fim" | "inicioOriginal"
> {
  inicio: string | null;
  fim: string | null;
  inicioOriginal: string | null;
  rrule: string | null;
  observacao: string | null;
  serieInicio: string | null;
  serieFim: string | null;
}

export function paraJson(
  i: ItemAgenda,
  serie?: {
    rrule: string | null;
    observacao: string | null;
    inicio: Date;
    fim: Date;
  },
): ItemJson {
  return {
    ...i,
    inicio: i.inicio?.toISOString() ?? null,
    fim: i.fim?.toISOString() ?? null,
    inicioOriginal: i.inicioOriginal?.toISOString() ?? null,
    rrule: serie?.rrule ?? null,
    observacao: serie?.observacao ?? null,
    serieInicio: serie?.inicio.toISOString() ?? null,
    serieFim: serie?.fim.toISOString() ?? null,
  };
}
