// 16: situação da amostra de um produto (prazo de 14 dias do TikTok a partir do recebimento), para a lista e a
// página do produto. Dias contados no calendário de Brasília (`hoje` vem de hojeLocal()).
import { somarDias } from "@/lib/agenda/tempo";

export const PRAZO_PADRAO = 14;
export type Controle = "prazo" | "aguardando" | "antigo";
export interface AmostraBase {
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
