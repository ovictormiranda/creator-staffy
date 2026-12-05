// 08c: os dois níveis de edição que ela escolhe ao mandar (e ao editar de novo).

export type Nivel = "pro" | "pro_max";
export const NIVEIS_VALIDOS: readonly Nivel[] = ["pro", "pro_max"];

export const NIVEIS: Record<Nivel, { nome: string; texto: string }> = {
  pro: {
    nome: "Edição PRO",
    texto:
      "Cortes e montagem automáticos, com uma revisão da IA antes de montar.",
  },
  pro_max: {
    nome: "Edição PRO MAX",
    texto: "A IA edita trecho a trecho, como um editor, e confere cada vídeo.",
  },
};

export const rotuloNivel = (n: Nivel): "PRO" | "PRO MAX" =>
  n === "pro_max" ? "PRO MAX" : "PRO";

/** Minutos até ficar pronta, pelo tamanho do bruto (PRO: 2,2 min por minuto, como o worker do 08a; PRO MAX: 8, mínimo 40). */
export function minutosEstimados(nivel: Nivel, brutoS: number | null): number {
  if (brutoS === null || !Number.isFinite(brutoS) || brutoS <= 0)
    return nivel === "pro_max" ? 60 : 30;
  const min = brutoS / 60;
  return nivel === "pro_max"
    ? Math.max(40, Math.round(8 * min))
    : Math.max(10, Math.round(2.2 * min));
}

export function textoTempo(min: number): string {
  if (min < 60) return `Pronta em ~${min} min`;
  const r = Math.round(min / 5) * 5;
  const h = Math.floor(r / 60);
  const m = r % 60;
  return `Pronta em ~${h} h${m ? ` ${m} min` : ""}`;
}
