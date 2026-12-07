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
const CHAVE: Record<EtapaTrabalho, "prep" | "rec" | "val"> = { curadoria: "prep", gravacao: "rec", revisao: "val" };
const num = (v: unknown) => (typeof v === "number" && v > 0 ? v : null);

/** Trechos de uma etapa guardada: do início ao fim, sem as pausas; aberta termina na pausa aberta ou na última atualização. */
function trechos(ini: number, fimEtapa: number | null, pausas: Pausa[], ultima: number): [number, number][] {
  const ordenadas = [...pausas].sort((a, b) => a[0] - b[0]);
  const aberta = ordenadas.find((p) => p[1] === null);
  const fim = fimEtapa ?? (aberta ? aberta[0] : Math.max(ini, ultima));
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

export function blocosDaSessao(s: SessaoTempo, pontos: Ponto[]): Bloco[] {
  const meus = pontos.filter((p) => p.sessaoId === s.id);
  const temPonto = meus.length > 0;
  const ultima = Date.parse(s.atualizadaEm);
  const r: Bloco[] = [];
  for (const etapa of ETAPAS_TRABALHO) {
    // gravação vem sempre do intervalo guardado: no app Câmera a página fica escondida e o ponto não bate
    const daEtapa = etapa === "gravacao" ? [] : meus.filter((p) => p.etapa === etapa);
    if (daEtapa.length) {
      for (const p of daEtapa) r.push({ sessaoId: s.id, produtoId: s.produtoId, etapa, inicio: Date.parse(p.inicio), fim: Date.parse(p.fim), aproximado: false });
      continue;
    }
    const k = CHAVE[etapa];
    const ini = num(s.t[`${k}_ini`]);
    if (!ini) continue;
    for (const [a, b] of trechos(ini, num(s.t[`${k}_fim`]), s.t.pausas?.[k] ?? [], ultima)) {
      if (b > a) r.push({ sessaoId: s.id, produtoId: s.produtoId, etapa, inicio: a, fim: b, aproximado: !temPonto });
    }
  }
  return r.sort((a, b) => a.inicio - b.inicio);
}

export interface TotalDia {
  total: number;
  curadoria: number;
  gravacao: number;
  revisao: number;
}
const zero = (): TotalDia => ({ total: 0, curadoria: 0, gravacao: 0, revisao: 0 });

/** Soma por dia local (São Paulo), de `de` a `ate` inclusive; bloco que atravessa a meia-noite divide. */
export function porDia(blocos: Bloco[], de: string, ate: string): Record<string, TotalDia> {
  const r: Record<string, TotalDia> = {};
  for (let d = de; d <= ate; d = somarDias(d, 1)) {
    const ini = paraUtc(d, "00:00").getTime();
    const fim = paraUtc(somarDias(d, 1), "00:00").getTime();
    const t = (r[d] = zero());
    for (const b of blocos) {
      const ms = Math.min(b.fim, fim) - Math.max(b.inicio, ini);
      if (ms <= 0) continue;
      t.total += ms;
      t[b.etapa] += ms;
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
