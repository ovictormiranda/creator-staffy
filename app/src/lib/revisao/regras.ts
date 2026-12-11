// Regras da revisão dos vídeos (07d), portadas do protótipo (fTrocar, fAnterior, fSalvar, irProx):
// os testes dourados comparam com a cópia literal em __dourado__.

export type Campo = "headline" | "legenda" | "hashtags";
export const CAMPOS: readonly [Campo, string][] = [["headline", "Headline"], ["legenda", "Legenda"], ["hashtags", "Hashtags"]];
export interface Slot {
  hist: string[];
  i: number;
  alts?: string[];
}
export interface VideoRev {
  id: string;
  status: "pendente" | "aprovado" | "reprovado";
  textos: Partial<Record<Campo, Slot>>;
}
export type EventoTexto = { campo: Campo; acao: "trocar" | "editar" | "ia"; antes: string; depois: string };
type Evento = Omit<EventoTexto, "campo">;

export const atual = (s?: Slot): string => (s ? (s.hist[s.i] ?? "") : "");

/** O servidor guarda até 50 versões por campo: as mais antigas saem primeiro. */
export const MAX_VERSOES = 50;
function limitar(s: Slot): Slot {
  const sobra = s.hist.length - MAX_VERSOES;
  return sobra > 0 ? { ...s, hist: s.hist.slice(sobra), i: Math.max(0, s.i - sobra) } : s;
}

/** Próxima versão já vista; senão a primeira alternativa ainda não usada (do vídeo, ou da sessão). */
export function trocar(s: Slot, pool: string[] = []): { slot: Slot; evento?: Evento; semOpcao?: true } {
  if (s.i < s.hist.length - 1) return { slot: { ...s, i: s.i + 1 } };
  const opcoes = s.alts?.length ? s.alts : pool;
  const nx = opcoes.find((x) => !s.hist.includes(x));
  if (!nx) return { slot: s, semOpcao: true };
  const hist = [...s.hist, nx];
  return { slot: limitar({ ...s, hist, i: hist.length - 1 }), evento: { acao: "trocar", antes: hist[hist.length - 2], depois: nx } };
}

export function anterior(s: Slot): Slot {
  return s.i > 0 ? { ...s, i: s.i - 1 } : s;
}

/** Texto novo vira a versão seguinte (descarta as que vinham depois da atual). */
export function editar(s: Slot, v: string): { slot: Slot; evento?: Evento } {
  const old = s.hist[s.i];
  if (!v || v === old) return { slot: s };
  const hist = [...s.hist.slice(0, s.i + 1), v];
  return { slot: limitar({ ...s, hist, i: hist.length - 1 }), evento: { acao: "editar", antes: old, depois: v } };
}

export function comIA(s: Slot, texto: string): { slot: Slot; evento: Evento } {
  const hist = [...s.hist, texto];
  return { slot: limitar({ ...s, hist, i: hist.length - 1 }), evento: { acao: "ia", antes: hist[hist.length - 2], depois: texto } };
}

export function proximoPendente(vs: VideoRev[], idx: number): number | null {
  const i = vs.findIndex((v, j) => j > idx && v.status !== "aprovado" && v.status !== "reprovado");
  return i >= 0 ? i : null;
}

export function contagens(vs: (VideoRev & { postadoEm?: string | null })[]): { aprovados: number; reprovados: number; pendentes: number; postados: number } {
  const n = (st: VideoRev["status"]) => vs.filter((v) => v.status === st).length;
  return { aprovados: n("aprovado"), reprovados: n("reprovado"), pendentes: n("pendente"), postados: vs.filter((v) => v.status === "aprovado" && !!v.postadoEm).length };
}

export const copiarLegenda = (v: VideoRev): string => `${atual(v.textos.legenda)}\n\n${atual(v.textos.hashtags)}`;

/** "Postei" guarda o dia escolhido ao meio-dia de Brasília: nenhum fuso o empurra para outro dia. */
export const dataDoPost = (dia: string): string => `${dia}T12:00:00-03:00`;

export function diaDoPost(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

/** 27: aviso da história que o worker grava em `textos.historia` (vídeo cujo corpo não cumpre o gancho). */
export function historiaDe(j: unknown): string | null {
  const h = j && typeof j === "object" ? (j as Record<string, unknown>).historia : null;
  return typeof h === "string" && h.trim() ? h.trim().slice(0, 200) : null;
}
