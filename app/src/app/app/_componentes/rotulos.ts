import type { TipoCompromisso } from "@/lib/agenda/rotas";
import { partesLocais } from "@/lib/agenda/tempo";

export const ROTULO_TIPO: Record<TipoCompromisso, string> = {
  gravacao: "Gravação",
  live: "Live",
  treino: "Treino",
  estudo: "Estudo",
  trabalho: "Trabalho",
  casa: "Casa",
  outro: "Outro",
};
export const ROTULO_STATUS = { aconteceu: "aconteceu", adiado: "adiado", cancelado: "cancelado" } as const;
export const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const SEMANA_LONGA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export const hora = (iso: string | null) => (iso ? partesLocais(new Date(iso)).hora : "");
/** Classe de cor do bloco por tipo (tokens do design system). */
export const classeTipo = (t: TipoCompromisso) => (t === "gravacao" ? "ag-gravacao" : t === "live" ? "ag-live" : "ag-rotina");
export function diaPorExtenso(dia: string): { semana: string; resto: string } {
  const [a, m, d] = dia.split("-").map(Number);
  const ds = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
  return { semana: SEMANA_LONGA[ds], resto: `${d} de ${MESES[m - 1]}` };
}
