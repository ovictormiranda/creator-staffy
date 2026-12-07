import type { Nivel } from "@/lib/edicao/niveis";
import { diaDaSemana, somarDias } from "@/lib/agenda/tempo";
import { MODOS } from "@/lib/preparacao/regras";
import type { PedidoAvulso } from "@/lib/preparacao/rotas";
import { diaDoPost } from "@/lib/revisao/regras";
import type { Acervo, BrutoA, JobA, SessaoA, VideoA } from "./tipos";

export type EstadoGravacao = "falta_enviar" | "pronto_para_editar" | "em_edicao" | "editado" | "precisa_ajuda";
export const ROTULO_ESTADO: Record<EstadoGravacao, string> = {
  falta_enviar: "Falta enviar",
  pronto_para_editar: "Pronto para editar",
  em_edicao: "Em edição",
  editado: "Editado",
  precisa_ajuda: "Precisa de ajuda",
};
const ANDANDO = new Set(["na_fila", "processando"]);
/** 08b: o que ela vê — barrado é só do operador até ele liberar. */
export const paraEla = (v: VideoA): boolean => v.status !== "barrado";
const porData = (a: { criadoEm: string }, b: { criadoEm: string }) => a.criadoEm.localeCompare(b.criadoEm);

/** Estado de uma gravação na lista de Brutos; null = ainda em preparação (não aparece). */
export function estadoDaGravacao(s: SessaoA, brutos: BrutoA[], jobs: JobA[], videos: VideoA[]): EstadoGravacao | null {
  const js = jobs.filter((j) => j.sessaoId === s.id).sort(porData);
  if (js.some((j) => ANDANDO.has(j.status))) return "em_edicao";
  const ultimoPronto = js.filter((j) => j.status === "pronto").at(-1);
  const ajuda = js.filter((j) => j.status === "precisa_ajuda" || j.status === "erro").at(-1);
  if (ajuda && (!ultimoPronto || ajuda.criadoEm > ultimoPronto.criadoEm)) return "precisa_ajuda";
  if (videos.some((v) => v.sessaoId === s.id && paraEla(v))) return "editado";
  if (s.status !== "bruto") return null;
  const bs = brutos.filter((b) => b.sessaoId === s.id);
  return bs.some((b) => b.status === "enviado") && !bs.some((b) => b.status === "enviando") ? "pronto_para_editar" : "falta_enviar";
}

/** Para o operador (veio do "Brutos para editar" do Mais): o pedido do avulso ou a montagem da sessão. */
export function detalheDoPedido(tipo: string, config: { modo?: string; pedido?: PedidoAvulso }): string {
  if (tipo === "avulso") {
    const o = config.pedido?.o_que;
    const itens = [o?.cortes && "cortes", o?.audio && "áudio", o?.textos && "textos", o?.curto && "cortes curtos"].filter(Boolean).join(", ");
    return `Pedido: ${itens || "sem pedido"}${config.pedido?.obs ? ` · “${config.pedido.obs}”` : ""}`;
  }
  return `Montagem: ${(MODOS[config.modo ?? "aleatorio"] ?? MODOS.aleatorio)[0].toLowerCase()}`;
}

export interface Edicao {
  /** jobId, ou "sem-job" para os vídeos de antes do 07h */
  chave: string;
  numero: number;
  sessaoId: string;
  data: string;
  videos: VideoA[];
  /** 08c: nível do pedido que gerou a edição (sem job = sem nível) */
  nivel?: Nivel;
  /** 13: observação de uma edição publicada do Mac (ex.: "PRO MAX pelo Mac") */
  obs?: string;
}

/** 13: pedidos que contam como edição mesmo sem vídeo (na fila, editando, parados) — a numeração não pula nem repete. */
export const SEM_VIDEO_CONTA = new Set(["na_fila", "processando", "precisa_ajuda", "erro"]);
type JobNum = { id: string; criadoEm: string; status?: string; nivel?: Nivel | string | null; worker?: string | null; motivo?: string | null };

/** Número de cada edição da sessão: "sem-job" primeiro; depois os pedidos em ordem, os com vídeo e os sem vídeo que ainda contam. */
export function numerarEdicoes(jobs: JobNum[], comVideo: Set<string>, temSemJob: boolean): Map<string, number> {
  const m = new Map<string, number>();
  let n = 0;
  if (temSemJob) m.set("sem-job", ++n);
  for (const j of [...jobs].sort(porData)) if (comVideo.has(j.id) || SEM_VIDEO_CONTA.has(j.status ?? "")) m.set(j.id, ++n);
  return m;
}

export const obsDoJob = (j: { worker?: string | null; motivo?: string | null }): string | undefined => (j.worker === "manual" && j.motivo?.trim() ? j.motivo.trim() : undefined);

/** "Edição 3 · PRO MAX pelo Mac", "Edição 2 · PRO MAX", "Edição 1". */
export function rotuloEdicao(e: { numero: number; nivel?: Nivel | string | null; obs?: string }): string {
  return `Edição ${e.numero}${e.obs ? ` · ${e.obs}` : e.nivel === "pro_max" ? " · PRO MAX" : ""}`;
}

/** Edições de uma gravação, na ordem: "sem-job" (Edição 1), depois os jobs com vídeo por data de criação. */
export function edicoes(sessaoId: string, jobs: JobA[], videos: VideoA[]): Edicao[] {
  const vs = videos.filter((v) => v.sessaoId === sessaoId && paraEla(v));
  const js = jobs.filter((x) => x.sessaoId === sessaoId).sort(porData);
  const dosJobs = new Set(js.map((j) => j.id));
  const r: Edicao[] = [];
  // sem job (antes do 07h) ou com um job que não está mais aqui: Edição 1, para nunca sumir
  const sem = vs.filter((v) => !v.jobId || !dosJobs.has(v.jobId));
  if (sem.length) r.push({ chave: "sem-job", numero: 0, sessaoId, data: sem.map((v) => v.criadoEm).sort()[0], videos: sem });
  for (const j of js) {
    const dela = vs.filter((v) => v.jobId === j.id);
    if (dela.length) r.push({ chave: j.id, numero: 0, sessaoId, data: j.terminadoEm ?? j.criadoEm, videos: dela, nivel: j.nivel, obs: obsDoJob(j) });
  }
  const num = numerarEdicoes(js, new Set(vs.map((v) => v.jobId ?? "")), sem.length > 0);
  return r.map((e) => ({ ...e, numero: num.get(e.chave) ?? 0, videos: [...e.videos].sort((a, b) => a.n - b.n) }));
}

/** 08b: barrados de uma edição (para o operador liberar ou descartar), na ordem do editor. */
export function barradosDoJob(jobId: string, videos: VideoA[]): VideoA[] {
  return videos.filter((v) => v.jobId === jobId && v.status === "barrado").sort((a, b) => a.n - b.n);
}

/** Revisão por edição (07h): as edições da sessão, a que abre (a pedida ou a mais recente) e os vídeos dela. */
export function abrirEdicao(
  videos: { id: string; jobId: string | null }[],
  jobs: JobNum[],
  pedida: string | null,
): {
  edicoes: { chave: string; numero: number; rotulo: string }[];
  atual: string | null;
  ids: string[];
  /** 13: pedidos sem vídeo que ainda contam (na fila, editando, parados), com o número deles */
  paradas: { id: string; numero: number; status: string; nivel: string }[];
} {
  const js = [...jobs].sort(porData);
  const dos = new Set(js.map((j) => j.id));
  const grupos: { chave: string; ids: string[] }[] = [];
  const sem = videos.filter((v) => !v.jobId || !dos.has(v.jobId)).map((v) => v.id);
  if (sem.length) grupos.push({ chave: "sem-job", ids: sem });
  for (const j of js) {
    const ids = videos.filter((v) => v.jobId === j.id).map((v) => v.id);
    if (ids.length) grupos.push({ chave: j.id, ids });
  }
  const aberta = grupos.find((g) => g.chave === pedida) ?? grupos.at(-1);
  const comVideo = new Set(grupos.map((g) => g.chave));
  const num = numerarEdicoes(js, comVideo, comVideo.has("sem-job"));
  const porId = new Map(js.map((j) => [j.id, j]));
  return {
    edicoes: grupos.map((g) => {
      const j = porId.get(g.chave);
      const numero = num.get(g.chave) ?? 0;
      return { chave: g.chave, numero, rotulo: rotuloEdicao({ numero, nivel: j?.nivel, obs: j ? obsDoJob(j) : undefined }) };
    }),
    atual: aberta?.chave ?? null,
    ids: aberta?.ids ?? [],
    paradas: js
      .filter((j) => !comVideo.has(j.id) && SEM_VIDEO_CONTA.has(j.status ?? ""))
      .map((j) => ({ id: j.id, numero: num.get(j.id) ?? 0, status: j.status ?? "", nivel: j.nivel === "pro_max" ? "pro_max" : "pro" })),
  };
}

const visiveis = (a: Acervo) => {
  const ss = a.sessoes.filter((s) => !s.teste && !s.naLixeira);
  const ids = new Set(ss.map((s) => s.id));
  return { ss, ids, vs: a.videos.filter((v) => ids.has(v.sessaoId) && paraEla(v)) };
};

export function contadores(a: Acervo): { faltaEnviar: number; emEdicao: number; paraRevisar: number; faltaPostar: number } {
  const { ss, ids, vs } = visiveis(a);
  const andando = new Set(a.jobs.filter((j) => ANDANDO.has(j.status) && ids.has(j.sessaoId)).map((j) => j.sessaoId));
  return {
    faltaEnviar: ss.filter((s) => s.status === "bruto").length,
    emEdicao: andando.size,
    paraRevisar: vs.filter((v) => v.status === "pendente").length,
    faltaPostar: vs.filter((v) => v.status === "aprovado" && !v.postadoEm).length,
  };
}

export const normalizar = (t: string): string => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Só as gravações cujo produto contém a busca (sem acento, sem maiúsculas), com seus brutos, jobs e vídeos. */
export function filtrar(a: Acervo, busca: string): Acervo {
  const b = normalizar(busca);
  if (!b) return a;
  const sessoes = a.sessoes.filter((s) => normalizar(s.produto).includes(b));
  const ids = new Set(sessoes.map((s) => s.id));
  return { sessoes, brutos: a.brutos.filter((x) => ids.has(x.sessaoId)), jobs: a.jobs.filter((x) => ids.has(x.sessaoId)), videos: a.videos.filter((x) => ids.has(x.sessaoId)) };
}

// ---------- período ----------
export type Periodo = { tipo: "dia" | "semana" | "mes"; ref: string } | { tipo: "de"; de: string; ate: string };
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const valido = (d: string | null): d is string => !!d && DIA.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));
const fimDoMes = (ref: string) => {
  const [a, m] = ref.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
};

export function intervalo(p: Periodo): { de: string; ate: string } {
  if (p.tipo === "de") return { de: p.de, ate: p.ate };
  if (p.tipo === "dia") return { de: p.ref, ate: p.ref };
  if (p.tipo === "semana") {
    const seg = somarDias(p.ref, -((diaDaSemana(p.ref) + 6) % 7));
    return { de: seg, ate: somarDias(seg, 6) };
  }
  return { de: `${p.ref.slice(0, 7)}-01`, ate: fimDoMes(p.ref) };
}

export function mover(p: Periodo, passo: 1 | -1): Periodo {
  if (p.tipo !== "de") {
    if (p.tipo === "dia") return { tipo: "dia", ref: somarDias(p.ref, passo) };
    if (p.tipo === "semana") return { tipo: "semana", ref: somarDias(p.ref, 7 * passo) };
    const [a, m] = p.ref.split("-").map(Number);
    return { tipo: "mes", ref: new Date(Date.UTC(a, m - 1 + passo, 1)).toISOString().slice(0, 10) };
  }
  const dias = Math.round((Date.parse(p.ate) - Date.parse(p.de)) / 86_400_000) + 1;
  return { tipo: "de", de: somarDias(p.de, dias * passo), ate: somarDias(p.ate, dias * passo) };
}

export function lerPeriodo(sp: URLSearchParams, hoje: string): Periodo {
  const p = sp.get("p");
  const d = sp.get("d");
  if (p === "de") {
    const ate = sp.get("ate");
    if (valido(d) && valido(ate) && d <= ate) return { tipo: "de", de: d, ate };
  } else if (p === "dia" || p === "semana" || p === "mes") {
    return { tipo: p, ref: valido(d) ? d : hoje };
  }
  return { tipo: "mes", ref: hoje };
}

// ---------- painel ----------
export interface Painel {
  brutos: number;
  minutos: number;
  editados: number;
  postados: number;
  faltaPostar: number;
  produtos: number;
  aprovacao: number | null;
  porDia: { dia: string; n: number }[];
  porProduto: { produto: string; n: number }[];
  funil: { brutos: number; editados: number; aprovados: number; postados: number };
}

export function painel(a: Acervo, p: Periodo): Painel {
  const { de, ate } = intervalo(p);
  const dentro = (iso: string | null) => {
    if (!iso) return false;
    const d = diaDoPost(iso);
    return d >= de && d <= ate;
  };
  const { ss, ids, vs } = visiveis(a);
  const produto = new Map(ss.map((s) => [s.id, s.produto]));
  const fim = new Map(a.jobs.map((j) => [j.id, j.terminadoEm]));

  const brutosNo = a.brutos.filter((b) => ids.has(b.sessaoId) && b.status === "enviado" && dentro(b.criadoEm));
  const editados = vs.filter((v) => dentro((v.jobId && fim.get(v.jobId)) || v.criadoEm));
  const aprovados = editados.filter((v) => v.status === "aprovado").length;
  const reprovados = editados.filter((v) => v.status === "reprovado").length;
  const postados = vs.filter((v) => dentro(v.postadoEm));

  const dias: { dia: string; n: number }[] = [];
  for (let d = de; d <= ate && dias.length < 400; d = somarDias(d, 1)) dias.push({ dia: d, n: 0 });
  for (const v of postados) {
    const x = dias.find((y) => y.dia === diaDoPost(v.postadoEm!));
    if (x) x.n++;
  }
  const cont = new Map<string, number>();
  for (const v of editados) cont.set(produto.get(v.sessaoId)!, (cont.get(produto.get(v.sessaoId)!) ?? 0) + 1);
  const porProduto = [...cont.entries()].map(([produto, n]) => ({ produto, n })).sort((x, y) => y.n - x.n).slice(0, 8);

  const nBrutos = new Set(brutosNo.map((b) => b.sessaoId)).size;
  return {
    brutos: nBrutos,
    minutos: Math.round(brutosNo.reduce((t, b) => t + (b.duracaoS ?? 0), 0) / 60),
    editados: editados.length,
    postados: postados.length,
    faltaPostar: vs.filter((v) => v.status === "aprovado" && !v.postadoEm).length,
    produtos: cont.size,
    aprovacao: aprovados + reprovados ? aprovados / (aprovados + reprovados) : null,
    porDia: dias,
    porProduto,
    funil: { brutos: nBrutos, editados: editados.length, aprovados, postados: postados.length },
  };
}

/** 22: só os itens que um número do painel conta, no mesmo período (a lista que o card abre). */
export function doPeriodo(a: Acervo, p: Periodo, recorte: "brutos" | "editados" | "postados"): Acervo {
  const { de, ate } = intervalo(p);
  const dentro = (iso: string | null) => !!iso && diaDoPost(iso) >= de && diaDoPost(iso) <= ate;
  const fim = new Map(a.jobs.map((j) => [j.id, j.terminadoEm]));
  if (recorte === "brutos") {
    const com = new Set(a.brutos.filter((b) => b.status === "enviado" && dentro(b.criadoEm)).map((b) => b.sessaoId));
    return { ...a, sessoes: a.sessoes.filter((s) => com.has(s.id)) };
  }
  if (recorte === "postados") return { ...a, videos: a.videos.filter((v) => dentro(v.postadoEm)) };
  return { ...a, videos: a.videos.filter((v) => dentro((v.jobId && fim.get(v.jobId)) || v.criadoEm)) };
}
