// 16: situação da amostra de um produto (prazo de 14 dias do TikTok a partir do recebimento), para a lista e a
// página do produto. Dias contados no calendário de Brasília (`hoje` vem de hojeLocal()).
import { hojeLocal, somarDias } from "@/lib/agenda/tempo";

export const PRAZO_PADRAO = 14;
export type Controle = "prazo" | "aguardando" | "antigo";
export interface AmostraBase {
  /** 24: cada amostra tem o seu id (um produto pode ter várias). */
  id?: string;
  produtoId: string;
  controle: Controle;
  recebidoEm: string | null;
  prazoDias: number;
}
export interface Entrega {
  id: string;
  tipo: "video" | "live";
  feitoEm: string;
  origem: "manual" | "app";
  /** 24: entrega marcada numa amostra específica; sem ligação (e vídeo do app) vai para a mais antiga em aberto. */
  amostraId?: string | null;
}
export type EstadoAmostra = "vencido" | "contando" | "aguardando" | "cumprido" | "cumprido_atraso" | "antigo";
export interface SituacaoAmostra {
  estado: EstadoAmostra;
  venceEm: string | null;
  /** Dias até vencer: 0 = hoje é o último dia; negativo = vencido. */
  faltam: number | null;
  primeira: Entrega | null;
  diasAteCumprir: number | null;
  tom: "vermelho" | "laranja" | "amarelo" | "neutro";
  rotulo: string;
}

const diasEntre = (de: string, ate: string) => {
  const t = (d: string) => {
    const [a, m, x] = d.split("-").map(Number);
    return Date.UTC(a, m - 1, x);
  };
  return Math.round((t(ate) - t(de)) / 86_400_000);
};
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);
const NOME = { video: "vídeo", live: "live" } as const;

export function situacaoAmostra(a: AmostraBase | null, entregas: Entrega[], hoje: string): SituacaoAmostra {
  const vazio = { venceEm: null, faltam: null, primeira: null, diasAteCumprir: null, tom: "neutro" as const };
  if (!a || a.controle === "antigo" || (a.controle === "prazo" && !a.recebidoEm)) {
    return { ...vazio, estado: "antigo", rotulo: "antigo" };
  }
  if (a.controle === "aguardando") return { ...vazio, estado: "aguardando", rotulo: "ainda não recebi" };
  const recebido = a.recebidoEm!;
  const venceEm = somarDias(recebido, a.prazoDias);
  const faltam = diasEntre(hoje, venceEm);
  const validas = entregas.filter((x) => x.feitoEm >= recebido).sort((x, y) => x.feitoEm.localeCompare(y.feitoEm));
  const primeira = validas[0] ?? null;
  if (primeira) {
    const dias = diasEntre(recebido, primeira.feitoEm);
    const atraso = primeira.feitoEm > venceEm;
    const quando = `${NOME[primeira.tipo]} em ${ddmm(primeira.feitoEm)}`;
    return {
      estado: atraso ? "cumprido_atraso" : "cumprido",
      venceEm,
      faltam,
      primeira,
      diasAteCumprir: dias,
      tom: "neutro",
      rotulo: atraso
        ? `${quando} · ${plural(dias, "dia", "dias")}, com atraso`
        : `${quando} (${dias === 0 ? "no mesmo dia" : plural(dias, "dia", "dias")})`,
    };
  }
  if (faltam < 0) {
    return { ...vazio, estado: "vencido", venceEm, faltam, tom: "vermelho", rotulo: `venceu há ${plural(-faltam, "dia", "dias")}` };
  }
  return {
    ...vazio,
    estado: "contando",
    venceEm,
    faltam,
    tom: faltam <= 3 ? "laranja" : faltam <= 5 ? "amarelo" : "neutro",
    rotulo: faltam === 0 ? "último dia" : `${faltam === 1 ? "falta 1 dia" : `faltam ${faltam} dias`} · ${ddmm(venceEm)}`,
  };
}

const GRUPO: Record<EstadoAmostra, number> = { vencido: 0, contando: 1, aguardando: 2, cumprido: 3, cumprido_atraso: 3, antigo: 4 };

/** Índices na ordem do filtro Amostras: vencidos (mais atrasado primeiro), contando (vence antes primeiro),
 * aguardando, cumpridos (mais recente primeiro), antigos (nome). */
export function ordemAmostras(xs: { situacao: SituacaoAmostra; nome: string }[]): number[] {
  const chave = (s: SituacaoAmostra): number | string => {
    if (s.estado === "vencido" || s.estado === "contando") return s.faltam!;
    if (s.primeira) return s.primeira.feitoEm;
    return 0;
  };
  return xs
    .map((_, i) => i)
    .sort((i, j) => {
      const a = xs[i].situacao;
      const b = xs[j].situacao;
      if (GRUPO[a.estado] !== GRUPO[b.estado]) return GRUPO[a.estado] - GRUPO[b.estado];
      const ka = chave(a);
      const kb = chave(b);
      if (typeof ka === "string" && typeof kb === "string" && ka !== kb) return kb.localeCompare(ka);
      if (typeof ka === "number" && typeof kb === "number" && ka !== kb) return ka - kb;
      return xs[i].nome.localeCompare(xs[j].nome, "pt-BR");
    });
}

/** Entregas por produto: as marcadas à mão e os vídeos marcados como postados no app (sessão do produto), no dia
 * de Brasília em que foram postados. */
export function entregasPorProduto(
  manuais: { id: string; produtoId: string; tipo: "video" | "live"; feitoEm: string; amostraId?: string | null }[],
  sessoes: { id: string; produtoId: string | null }[],
  postados: { id: string; sessaoId: string; postadoEm: string }[],
): Record<string, Entrega[]> {
  const out: Record<string, Entrega[]> = {};
  const add = (p: string, x: Entrega) => (out[p] ??= []).push(x);
  for (const m of manuais) add(m.produtoId, { id: m.id, tipo: m.tipo, feitoEm: m.feitoEm, origem: "manual", ...(m.amostraId ? { amostraId: m.amostraId } : {}) });
  const produtoDa = new Map(sessoes.map((s) => [s.id, s.produtoId]));
  for (const v of postados) {
    const p = produtoDa.get(v.sessaoId);
    if (p) add(p, { id: v.id, tipo: "video", feitoEm: hojeLocal(new Date(v.postadoEm)), origem: "app" });
  }
  for (const xs of Object.values(out)) xs.sort((a, b) => a.feitoEm.localeCompare(b.feitoEm) || a.id.localeCompare(b.id));
  return out;
}

export interface AmostraComSituacao {
  amostra: AmostraBase & { id: string };
  situacao: SituacaoAmostra;
  /** As entregas que contaram para esta amostra. */
  entregas: Entrega[];
}

/**
 * 24: situação de cada amostra de um produto. A entrega ligada vai para a sua amostra; a sem ligação (e o vídeo
 * postado pelo app) vai, em ordem de data, para a amostra recebida mais antiga ainda sem entrega, recebida até o dia.
 * Ordem: recebidas pela data de recebimento, depois as aguardando.
 */
export function situacoesDoProduto(amostras: (AmostraBase & { id: string })[], entregas: Entrega[], hoje: string): AmostraComSituacao[] {
  const ordem = [...amostras].sort((a, b) => {
    const ra = a.controle === "prazo" && a.recebidoEm ? a.recebidoEm : "9999";
    const rb = b.controle === "prazo" && b.recebidoEm ? b.recebidoEm : "9999";
    return ra.localeCompare(rb) || a.id.localeCompare(b.id);
  });
  const deCada = new Map<string, Entrega[]>(ordem.map((a) => [a.id, []]));
  for (const e of entregas) if (e.amostraId && deCada.has(e.amostraId)) deCada.get(e.amostraId)!.push(e);
  const cumprida = (a: AmostraBase & { id: string }) => deCada.get(a.id)!.some((e) => !!a.recebidoEm && e.feitoEm >= a.recebidoEm);
  const soltas = entregas.filter((e) => !e.amostraId || !deCada.has(e.amostraId)).sort((x, y) => x.feitoEm.localeCompare(y.feitoEm) || x.id.localeCompare(y.id));
  for (const e of soltas) {
    const alvo = ordem.find((a) => a.controle === "prazo" && a.recebidoEm && a.recebidoEm <= e.feitoEm && !cumprida(a));
    if (alvo) deCada.get(alvo.id)!.push(e);
  }
  return ordem.map((a) => {
    const es = deCada.get(a.id)!.sort((x, y) => x.feitoEm.localeCompare(y.feitoEm));
    return { amostra: a, situacao: situacaoAmostra(a, es, hoje), entregas: es };
  });
}

/** A amostra que representa o produto nas listas: a mais urgente (mesma ordem do filtro Amostras). */
export function principal(xs: AmostraComSituacao[]): AmostraComSituacao | null {
  if (!xs.length) return null;
  return xs[ordemAmostras(xs.map((x) => ({ situacao: x.situacao, nome: x.amostra.id })))[0]];
}

/** Em aberto = ainda precisa de vídeo ou live (vencida, contando ou aguardando chegar). */
export const emAberto = (s: SituacaoAmostra) => s.estado === "vencido" || s.estado === "contando" || s.estado === "aguardando";

/** 24: situação de todas as amostras da creator, por produto. */
export function situacoesPorProduto(amostras: (AmostraBase & { id: string })[], entregas: Record<string, Entrega[]>, hoje: string): Record<string, AmostraComSituacao[]> {
  const porProduto: Record<string, (AmostraBase & { id: string })[]> = {};
  for (const a of amostras) (porProduto[a.produtoId] ??= []).push(a);
  return Object.fromEntries(Object.entries(porProduto).map(([p, xs]) => [p, situacoesDoProduto(xs, entregas[p] ?? [], hoje)]));
}
