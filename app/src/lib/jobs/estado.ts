// Estado da edição automática (08a) como a creator e o operador leem na tela.
export type StatusJob =
  "na_fila" | "processando" | "pronto" | "precisa_ajuda" | "erro" | string;

export const ETAPAS: Record<string, string> = {
  baixar: "baixando os arquivos",
  transcrever: "ouvindo o que você falou",
  segmentar: "separando ganchos, módulos e finais",
  revisar: "revisando os cortes",
  agente: "editando com a IA",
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

export function estadoDoJob(
  job: { status: StatusJob; etapa: string | null },
  sinalEm: Date | null,
  agora: Date,
): { rotulo: string; detalhe?: string } | null {
  if (job.status === "na_fila") {
    const desligado =
      !sinalEm || agora.getTime() - sinalEm.getTime() > DESLIGADO_MS;
    return desligado
      ? {
          rotulo: "Na fila",
          detalhe:
            "O computador do Victor está desligado. A edição começa quando ele ligar.",
        }
      : { rotulo: "Na fila" };
  }
  if (job.status === "processando") {
    const e = job.etapa ? ETAPAS[job.etapa] : undefined;
    return { rotulo: e ? `Editando: ${e}` : "Editando" };
  }
  if (job.status === "precisa_ajuda" || job.status === "erro")
    return { rotulo: "Precisa de ajuda: o Victor foi avisado." };
  return null;
}

/** Vídeos barrados nas conferências, gravados pelo worker no resumo da publicação. */
export function barradosDoLog(log: unknown): { n: number; motivo: string }[] {
  if (!Array.isArray(log)) return [];
  const pub = [...log]
    .reverse()
    .find(
      (l) =>
        l &&
        typeof l === "object" &&
        (l as { etapa?: string }).etapa === "publicado",
    ) as { barrados?: unknown } | undefined;
  return Array.isArray(pub?.barrados)
    ? pub.barrados.filter(
        (b): b is { n: number; motivo: string } =>
          typeof b?.n === "number" && typeof b?.motivo === "string",
      )
    : [];
}

// ---------- barra de progresso (desenho 2026-12-03-08a-progresso) ----------
export interface Progresso {
  etapa?: string;
  feito?: number;
  total?: number;
  pct?: number;
  previsto_s?: number;
}
export interface JobProgresso {
  status: StatusJob;
  etapa: string | null;
  progresso?: Progresso | null;
  iniciadoEm?: string | null;
  proximaEm?: string | null;
  /** vídeos que já passaram (publicação parcial quando precisa de ajuda) */
  prontos?: number;
}
export interface VisaoProgresso {
  titulo: string;
  pct: number | null;
  tom: "normal" | "ajuda";
  etapas: {
    rotulo: string;
    estado: "feita" | "atual" | "por_vir";
    detalhe?: string;
  }[];
  linhas: string[];
  decorridoMin?: number;
}

const PASSOS: [string, string[]][] = [
  ["Recebendo o vídeo", ["baixar"]],
  ["Ouvindo o que você falou", ["transcrever"]],
  [
    "Montando a estratégia",
    ["segmentar", "takes", "cenarios", "apertar", "revisar", "planejar"],
  ],
  ["Editando os vídeos", ["agente", "trechos", "montar"]],
  ["Conferindo cada vídeo", ["conferir"]],
  ["Escrevendo headlines e legendas", ["textos"]],
  ["Publicando", ["publicar"]],
];
const AJUDA =
  "Algo travou na edição. O Victor já foi avisado e resolve. Não precisa enviar de novo.";
const ESPERE = "Pode fechar o app: avisamos no iPhone quando ficar pronto.";

export function progressoDoJob(
  job: JobProgresso,
  sinalEm: Date | null,
  agora: Date,
): VisaoProgresso | null {
  const min = (ms: number) => Math.max(1, Math.round(ms / 60_000));
  if (job.status === "precisa_ajuda" || job.status === "erro") {
    const linhas = [AJUDA];
    if (job.prontos)
      linhas.push(
        `${job.prontos} ${job.prontos === 1 ? "vídeo já está pronto" : "vídeos já estão prontos"} para revisar.`,
      );
    return {
      titulo: "Precisa de ajuda",
      pct: null,
      tom: "ajuda",
      etapas: [],
      linhas,
    };
  }
  if (job.status === "na_fila") {
    const espera = job.proximaEm
      ? new Date(job.proximaEm).getTime() - agora.getTime()
      : 0;
    if (espera > 0)
      return {
        titulo: "Na fila",
        pct: null,
        tom: "normal",
        etapas: [],
        linhas: [`Tentando de novo em ${min(espera)} min. ${ESPERE}`],
      };
    const desligado =
      !sinalEm || agora.getTime() - sinalEm.getTime() > 10 * 60_000;
    return {
      titulo: "Na fila",
      pct: null,
      tom: "normal",
      etapas: [],
      linhas: [
        desligado
          ? "A edição começa quando o computador do Victor ligar. Você não precisa fazer nada."
          : "Começa em instantes.",
      ],
    };
  }
  if (job.status !== "processando") return null;
  const p = job.progresso ?? {};
  const atual = p.etapa ?? job.etapa ?? "baixar";
  const iAtual = Math.max(
    0,
    PASSOS.findIndex(([, es]) => es.includes(atual)),
  );
  const etapas = PASSOS.map(([rotulo], i) => {
    const estado = i < iAtual ? "feita" : i === iAtual ? "atual" : "por_vir";
    const detalhe =
      estado === "atual" && p.total
        ? `${p.feito ?? 0} de ${p.total}`
        : undefined;
    return {
      rotulo,
      estado,
      ...(detalhe ? { detalhe } : {}),
    } as VisaoProgresso["etapas"][number];
  });
  const decorrido = job.iniciadoEm
    ? agora.getTime() - new Date(job.iniciadoEm).getTime()
    : 0;
  const linhas = [
    p.previsto_s
      ? `Leva uns ${min(p.previsto_s * 1000)} minutos. ${ESPERE}`
      : ESPERE,
  ];
  return {
    titulo: "Editando seus vídeos",
    pct: Math.max(1, Math.min(99, Math.round(p.pct ?? 0))),
    tom: "normal",
    etapas,
    linhas,
    ...(decorrido > 0 ? { decorridoMin: Math.round(decorrido / 60_000) } : {}),
  };
}
