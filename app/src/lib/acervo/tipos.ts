import type { Nivel } from "@/lib/edicao/niveis";
import type { Progresso } from "@/lib/jobs/estado";

/** Uma gravação (sessão) como o Acervo a vê. */
export interface SessaoA {
  id: string;
  tipo: string;
  status: string;
  produto: string;
  /** 22: para o nome do produto virar link */
  produtoId?: string | null;
  criadaEm: string;
  teste: boolean;
  naLixeira: boolean;
  /** para o operador: o pedido do avulso ou a montagem escolhida */
  detalhe: string;
}
export interface BrutoA {
  id: string;
  sessaoId: string;
  nome: string;
  tamanho: number;
  duracaoS: number | null;
  status: string;
  criadoEm: string;
  /** arquivo já apagado para liberar espaço (07d) */
  apagado: boolean;
  /** gravado pela câmera do app (meta.take) */
  take: boolean;
}
export interface JobA {
  id: string;
  sessaoId: string;
  status: string;
  etapa: string | null;
  progresso: Progresso | null;
  iniciadoEm: string | null;
  proximaEm: string | null;
  criadoEm: string;
  terminadoEm: string | null;
  /** motivo do "editar de novo" */
  motivo: string | null;
  /** 13: "manual" quando a edição foi publicada do Mac (publicar-pasta); aí o motivo é a observação */
  worker?: string | null;
  /** 08c: nível da edição e o custo de IA dela */
  nivel: Nivel;
  custoIaUsd: number;
  log: string[];
  barrados: { n: number; motivo: string }[];
}
export interface VideoA {
  id: string;
  sessaoId: string;
  jobId: string | null;
  n: number;
  nome: string | null;
  /** 08b: "barrado" só chega para o operador (o banco esconde da creator) */
  status: "pendente" | "aprovado" | "reprovado" | "barrado";
  /** motivo do barrado (ou da reprovação) */
  motivo: string | null;
  postadoEm: string | null;
  headline: string;
  legenda: string;
  hashtags: string;
  temArquivo: boolean;
  temCapa: boolean;
  criadoEm: string;
}
export interface Acervo {
  sessoes: SessaoA[];
  brutos: BrutoA[];
  jobs: JobA[];
  videos: VideoA[];
}
