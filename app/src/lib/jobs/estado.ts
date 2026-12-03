// Estado da edição automática (08a) como a creator e o operador leem na tela.
export type StatusJob = "na_fila" | "processando" | "pronto" | "precisa_ajuda" | "erro" | string;

export const ETAPAS: Record<string, string> = {
  baixar: "baixando os arquivos",
  transcrever: "ouvindo o que você falou",
  segmentar: "separando ganchos, módulos e finais",
  takes: "separando ganchos, módulos e finais",
  cenarios: "separando os cenários",
  apertar: "acertando os cortes",
  planejar: "montando os vídeos",
  trechos: "gerando os vídeos",
  montar: "gerando os vídeos",
  conferir: "conferindo cada vídeo",
  textos: "escrevendo headlines e legendas",
  publicar: "subindo os vídeos",
};
const DESLIGADO_MS = 10 * 60_000;

export function estadoDoJob(job: { status: StatusJob; etapa: string | null }, sinalEm: Date | null, agora: Date): { rotulo: string; detalhe?: string } | null {
  if (job.status === "na_fila") {
    const desligado = !sinalEm || agora.getTime() - sinalEm.getTime() > DESLIGADO_MS;
    return desligado ? { rotulo: "Na fila", detalhe: "O computador do Victor está desligado. A edição começa quando ele ligar." } : { rotulo: "Na fila" };
  }
  if (job.status === "processando") {
    const e = job.etapa ? ETAPAS[job.etapa] : undefined;
    return { rotulo: e ? `Editando: ${e}` : "Editando" };
  }
  if (job.status === "precisa_ajuda" || job.status === "erro") return { rotulo: "Precisa de ajuda: o Victor foi avisado." };
  return null;
}

/** Vídeos barrados nas conferências, gravados pelo worker no resumo da publicação. */
export function barradosDoLog(log: unknown): { n: number; motivo: string }[] {
  if (!Array.isArray(log)) return [];
  const pub = [...log].reverse().find((l) => l && typeof l === "object" && (l as { etapa?: string }).etapa === "publicado") as { barrados?: unknown } | undefined;
  return Array.isArray(pub?.barrados) ? pub.barrados.filter((b): b is { n: number; motivo: string } => typeof b?.n === "number" && typeof b?.motivo === "string") : [];
}
