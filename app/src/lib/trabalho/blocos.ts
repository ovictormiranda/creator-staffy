// 23: horas trabalhadas — junta o ponto (B) com os intervalos que a sessão já guarda (A) e soma por dia.
import { paraUtc, somarDias } from "@/lib/agenda/tempo";

export type EtapaTrabalho = "curadoria" | "gravacao" | "revisao";
export const ETAPAS_TRABALHO: EtapaTrabalho[] = ["curadoria", "gravacao", "revisao"];
export const ROTULO_ETAPA_TRABALHO: Record<EtapaTrabalho, string> = { curadoria: "curadoria", gravacao: "gravação", revisao: "revisão" };

export interface Bloco {
  sessaoId: string;
  produtoId: string | null;
  etapa: EtapaTrabalho;
  inicio: number;
  fim: number;
  /** veio dos intervalos guardados de uma sessão sem ponto (o passado) */
  aproximado: boolean;
}
type Pausa = [number, number | null];
export interface SessaoTempo {
  id: string;
  produtoId: string | null;
  atualizadaEm: string;
  t: Partial<Record<"prep_ini" | "prep_fim" | "rec_ini" | "rec_fim" | "val_ini" | "val_fim", unknown>> & { pausas?: Partial<Record<"prep" | "rec" | "val", Pausa[]>> };
}
export interface Ponto {
  sessaoId: string;
  etapa: EtapaTrabalho;
  inicio: string;
  fim: string;
}

const MAX_TRECHO = 3 * 3_600_000;
/** curadoria/revisão do passado: a tela não pausava com o celular bloqueado, então cada trecho vale no máximo 1 h */
const MAX_APROXIMADO = 3_600_000;
const JUNTAR = 10 * 60_000;
const CHAVE: Record<EtapaTrabalho, "prep" | "rec" | "val"> = { curadoria: "prep", gravacao: "rec", revisao: "val" };
const num = (v: unknown) => (typeof v === "number" && v > 0 ? v : null);

/**
 * Trechos de uma etapa guardada: do início ao fim, sem as pausas; aberta termina na pausa aberta ou, se `adivinhar`,
 * na última atualização (sem isso, o último trecho sem fim conhecido fica de fora).
 */
function trechos(ini: number, fimEtapa: number | null, pausas: Pausa[], ultima: number, adivinhar: boolean): [number, number][] {
  const ordenadas = [...pausas].sort((a, b) => a[0] - b[0]);
  const aberta = ordenadas.find((p) => p[1] === null);
  const sabido = fimEtapa ?? (aberta ? aberta[0] : null);
  const fim = sabido ?? (adivinhar ? Math.max(ini, ultima) : -Infinity);
  if (fim === -Infinity) {
    // só os trechos fechados por pausas
    const r: [number, number][] = [];
    let de = ini;
    for (const [p0, p1] of ordenadas) {
      if (p1 === null) break;
      if (p0 > de) r.push([de, p0]);
      de = Math.max(de, p1);
    }
    return r.map(([a, b]) => [a, Math.min(b, a + MAX_TRECHO)]);
  }
  const r: [number, number][] = [];
  let de = ini;
  for (const [p0, p1] of ordenadas) {
    if (p0 >= fim) break;
    if (p0 > de) r.push([de, p0]);
    de = Math.max(de, p1 ?? fim);
  }
  if (fim > de) r.push([de, fim]);
  return r.map(([a, b]) => [a, Math.min(b, a + MAX_TRECHO)]);
}

/**
 * Curadoria e revisão: o ponto manda; o intervalo guardado só conta antes do primeiro ponto da etapa (aproximado).
 * Gravação: sempre o intervalo guardado (registro ao vivo de "gravar" a "terminei"; no app Câmera o ponto não bate).
 */
export function blocosDaSessao(s: SessaoTempo, pontos: Ponto[]): Bloco[] {
  const meus = pontos.filter((p) => p.sessaoId === s.id);
  const ultima = Date.parse(s.atualizadaEm);
  const r: Bloco[] = [];
  for (const etapa of ETAPAS_TRABALHO) {
    const daEtapa = etapa === "gravacao" ? [] : meus.filter((p) => p.etapa === etapa);
    for (const p of daEtapa) r.push({ sessaoId: s.id, produtoId: s.produtoId, etapa, inicio: Date.parse(p.inicio), fim: Date.parse(p.fim), aproximado: false });
    const corte = daEtapa.length ? Math.min(...daEtapa.map((p) => Date.parse(p.inicio))) : Infinity;
    const k = CHAVE[etapa];
    const ini = num(s.t[`${k}_ini`]);
    if (!ini) continue;
    const gravacao = etapa === "gravacao";
    for (const [a, b0] of trechos(ini, num(s.t[`${k}_fim`]), s.t.pausas?.[k] ?? [], ultima, gravacao)) {
      const b = Math.min(b0, corte, gravacao ? Infinity : a + MAX_APROXIMADO);
      if (b > a) r.push({ sessaoId: s.id, produtoId: s.produtoId, etapa, inicio: a, fim: b, aproximado: etapa !== "gravacao" });
    }
  }
  return r.sort((a, b) => a.inicio - b.inicio);
}

/** Para mostrar: junta blocos da mesma sessão e etapa separados por até 10 min; some o que tiver menos de 1 min. */
export function juntarBlocos(blocos: Bloco[]): Bloco[] {
  const r: Bloco[] = [];
  for (const b of [...blocos].sort((x, y) => x.sessaoId.localeCompare(y.sessaoId) || x.etapa.localeCompare(y.etapa) || x.inicio - y.inicio)) {
    const u = r[r.length - 1];
    if (u && u.sessaoId === b.sessaoId && u.etapa === b.etapa && b.inicio - u.fim <= JUNTAR) {
      u.fim = Math.max(u.fim, b.fim);
      u.aproximado = u.aproximado && b.aproximado;
    } else r.push({ ...b });
  }
  return r.filter((b) => b.fim - b.inicio >= 60_000).sort((x, y) => x.inicio - y.inicio);
}

export interface TotalDia {
  total: number;
  curadoria: number;
  gravacao: number;
  revisao: number;
}
const zero = (): TotalDia => ({ total: 0, curadoria: 0, gravacao: 0, revisao: 0 });

const PRIORIDADE: Record<EtapaTrabalho, number> = { gravacao: 0, revisao: 1, curadoria: 2 };

/** Pedaços de [a, b] que ainda não foram contados. */
function livres(a: number, b: number, contados: [number, number][]): [number, number][] {
  let r: [number, number][] = [[a, b]];
  for (const [c0, c1] of contados) {
    r = r.flatMap(([x, y]): [number, number][] => (c1 <= x || c0 >= y ? [[x, y]] : ([[x, Math.min(y, c0)], [Math.max(x, c1), y]] as [number, number][]).filter(([p, q]) => q > p)));
  }
  return r;
}

/**
 * Soma por dia local (São Paulo), de `de` a `ate` inclusive; bloco que atravessa a meia-noite divide. Tempo em que
 * dois blocos se sobrepõem conta uma vez só: primeiro o registrado (não aproximado), depois gravação, revisão, curadoria.
 */
export function porDia(blocos: Bloco[], de: string, ate: string): Record<string, TotalDia> {
  const ordem = [...blocos].sort((a, b) => Number(a.aproximado) - Number(b.aproximado) || PRIORIDADE[a.etapa] - PRIORIDADE[b.etapa] || a.inicio - b.inicio);
  const r: Record<string, TotalDia> = {};
  for (let d = de; d <= ate; d = somarDias(d, 1)) {
    const ini = paraUtc(d, "00:00").getTime();
    const fim = paraUtc(somarDias(d, 1), "00:00").getTime();
    const t = (r[d] = zero());
    const contados: [number, number][] = [];
    for (const b of ordem) {
      const a0 = Math.max(b.inicio, ini);
      const a1 = Math.min(b.fim, fim);
      if (a1 <= a0) continue;
      for (const [x, y] of livres(a0, a1, contados)) {
        t.total += y - x;
        t[b.etapa] += y - x;
        contados.push([x, y]);
      }
    }
  }
  return r;
}

export function somar(dias: TotalDia[]): TotalDia {
  return dias.reduce((a, d) => ({ total: a.total + d.total, curadoria: a.curadoria + d.curadoria, gravacao: a.gravacao + d.gravacao, revisao: a.revisao + d.revisao }), zero());
}

/** "45 min", "1 h", "3 h 20 min". */
export function duracao(ms: number): string {
  const min = Math.round(ms / 60_000);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}
