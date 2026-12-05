// Regras do plano de gravação, portadas do protótipo (app.js:10-12, 177-230, 141). Puras: nunca mudam a sessão.
// Os testes "dourados" (regras.test.ts) comparam com a cópia literal do protótipo.
import type { Corpo, ItemGancho, ItemTexto, Modulo, Sessao } from "./tipos";

export const NG = 15;
export const NM = 8;
export const NM_MAX = 15;
export const NC = 4;
export const CORPO: Record<
  Corpo,
  {
    n: string;
    min: number;
    max: number;
    mb: number;
    dur: string;
    vmax: number;
    mods: number;
  }
> = {
  "12": {
    n: "1 a 2 módulos",
    min: 1,
    max: 2,
    mb: 15,
    dur: "20–30 s",
    vmax: 60,
    mods: 4,
  },
  "23": {
    n: "2 a 3 módulos",
    min: 2,
    max: 3,
    mb: 20,
    dur: "28–38 s",
    vmax: 44,
    mods: 5,
  },
  "34": {
    n: "3 a 4 módulos",
    min: 3,
    max: 4,
    mb: 26,
    dur: "35–50 s",
    vmax: 34,
    mods: 6,
  },
};
export const MODOS: Record<string, [string, string]> = {
  aleatorio: ["Aleatório", "cada corte pode trocar de cenário"],
  troca: ["1 troca", "gancho num cenário; corpo e CTA juntos em outro"],
  mesmo: ["Mesmo cenário", "o vídeo inteiro num cenário só"],
  misturar: ["Misturar", "um pouco de cada modo"],
};
export const OPCOES_NVID = [20, 24, 30, 34, 40, 44, 50, 60];
/** Segundos por take, para estimar os minutos de gravação. */
export const SEG_POR_TAKE = 20;

export const corpoDe = (s: Pick<Sessao, "corpo">) => CORPO[s.corpo || "12"];
export const nvidDe = (s: Pick<Sessao, "nvid" | "ganchos" | "gextra">) =>
  s.nvid || ((s.ganchos || []).length + (s.gextra || []).length) * 2;
export const ngDe = (s: Pick<Sessao, "nvid" | "ganchos" | "gextra">) =>
  Math.ceil(nvidDe(s) / 2);
export const atual = <T>(slot: { hist: T[]; i: number }): T =>
  slot.hist[slot.i];

export function opcoesNvid(s: Pick<Sessao, "corpo">): number[] {
  const { vmax } = corpoDe(s);
  const o = OPCOES_NVID.filter((n) => n <= vmax);
  if (!o.includes(vmax)) o.push(vmax);
  return o;
}

export interface Take {
  k: string;
  n: string;
  it: ItemGancho | ItemTexto | Modulo | { texto: string; acao?: string };
}
export interface Cenario {
  nome: string;
  fala?: string;
  g: Take[];
  m: Take[];
  c: Take[];
  u: Take[];
  cenas?: Take[];
}

const ganchosDe = (s: Sessao): Take[] =>
  s.ganchos.map((sl, i) => ({ k: "g" + i, n: "G" + (i + 1), it: atual(sl) }));
const ctasDe = (s: Sessao): Take[] =>
  s.ctas.map((sl, i) => ({ k: "c" + i, n: "CTA" + (i + 1), it: atual(sl) }));
const tamanhosDe = (s: Sessao): Take[] =>
  s.mod_sel
    .filter((i) => s.modulos[i].obrig)
    .map((i) => ({ k: "m" + i, n: "Tamanhos", it: s.modulos[i] }));
const corpoTakes = (s: Sessao): Take[] =>
  s.mod_sel
    .filter((i) => !s.modulos[i].obrig)
    .map((i, j) => ({ k: "m" + i, n: "M" + (j + 1), it: s.modulos[i] }));
const extras = (s: Sessao): Take[] =>
  (s.gextra || []).map((x, i) => ({ k: "x" + i, n: "G+" + (i + 1), it: x }));

/** Sessões antigas, sem número de cenários: três cantos fixos. */
function planoAntigo(s: Sessao): Cenario[] {
  const g = ganchosDe(s);
  const tam = tamanhosDe(s);
  const ms = corpoTakes(s);
  const c = ctasDe(s);
  const a1 = Math.ceil(ms.length / 3);
  const a2 = a1 + Math.ceil((ms.length - a1) / 2);
  return [
    {
      nome: "Canto A",
      g: g.slice(0, 5),
      m: [...ms.slice(0, a1), ...tam],
      c: c.slice(0, 2),
      u: [],
    },
    {
      nome: "Canto B",
      g: g.slice(5, 10),
      m: [...ms.slice(a1, a2), ...tam.map((x) => ({ ...x, k: x.k + "b" }))],
      c: c.slice(2, 3),
      u: [],
    },
    {
      nome: "Canto C",
      g: g.slice(10, 15),
      m: [...ms.slice(a2), ...tam.map((x) => ({ ...x, k: x.k + "c" }))],
      c: c.slice(3, 4),
      u: [],
    },
  ];
}

/** Divisão por cenário: ganchos repartidos; corpo e CTAs gravados em todos os cenários. */
export function plano(s: Sessao): Cenario[] {
  if (s.tipo === "unico") {
    const cenas = (s.beats || []).map((b, i) => ({
      k: "b" + i,
      n: i + 1 + ". " + b.cena,
      it: { texto: b.o_que, acao: b.seg ? "~" + b.seg + " s" : "" },
    }));
    return [{ nome: s.formato_nome ?? "", g: [], m: [], c: [], u: [], cenas }];
  }
  if (!s.cen) {
    const pa = planoAntigo(s);
    pa[0].g = [...pa[0].g, ...extras(s)];
    return pa;
  }
  const N = s.cen;
  const g = ganchosDe(s);
  const tam = tamanhosDe(s);
  const ms = corpoTakes(s);
  const c = ctasDe(s);
  const kM =
    N <= 2
      ? ms.length
      : Math.min(
          ms.length,
          Math.max(corpoDe(s).mods, Math.ceil((ms.length * 2) / N)),
        );
  const kC = N <= 2 ? c.length : Math.min(c.length, 2);
  const out: Cenario[] = [];
  let gi = 0;
  for (let j = 0; j < N; j++) {
    const ng = Math.floor(g.length / N) + (j < g.length % N ? 1 : 0);
    const suf = j ? "@" + j : "";
    const tag = (x: Take) => ({ ...x, k: x.k + suf });
    const mj: (Take | undefined)[] = [];
    for (let t = 0; t < kM; t++)
      mj.push(ms[(j * Math.ceil(ms.length / N) + t) % ms.length]);
    const cj: Take[] = [];
    for (let t = 0; t < kC; t++) cj.push(c[(j * kC + t) % c.length]);
    out.push({
      nome: "Cenário " + (j + 1),
      fala: "CENÁRIO " + (j + 1),
      g: [...g.slice(gi, gi + ng), ...(j === 0 ? extras(s) : [])],
      m: [...(mj.filter(Boolean) as Take[]), ...tam].map(tag),
      c: cj.map(tag),
      u: [],
    });
    gi += ng;
  }
  return out;
}

export const nTakes = (s: Sessao) =>
  plano(s).reduce((a, c) => a + c.g.length + c.m.length + c.c.length, 0);

export interface ResumoPlano {
  videos: number;
  ganchos: number;
  takes: number;
  minutos: number;
  cenarios: number | null;
  modo: string | null;
  corpo: Corpo;
}
export function resumoPlano(s: Sessao): ResumoPlano {
  const takes = nTakes(s);
  return {
    videos: nvidDe(s),
    ganchos: s.ganchos.length + (s.gextra || []).length,
    takes,
    minutos: Math.round((takes * SEG_POR_TAKE) / 60),
    cenarios: s.cen ?? null,
    modo: s.modo ?? null,
    corpo: s.corpo || "12",
  };
}

export type Validacao =
  { ok: true } | { ok: false; bloco: "plano" | "corpo"; mensagem: string };
/** Mesmas regras e ordem do "Finalizar preparação" do protótipo. */
export function validarFinal(s: Sessao): Validacao {
  if (s.tipo === "unico") return { ok: true };
  const C = corpoDe(s);
  const nms = s.mod_sel.filter((i) => !s.modulos[i].obrig).length;
  if (nms < C.mods)
    return {
      ok: false,
      bloco: "corpo",
      mensagem: `Com ${C.n}, escolha pelo menos ${C.mods} módulos de corpo (além do tamanho). Agora: ${nms}.`,
    };
  if (s.cen_req && !s.cen)
    return {
      ok: false,
      bloco: "plano",
      mensagem: "Escolha quantos cenários você vai gravar.",
    };
  if (s.mod_sel.length < NM)
    return {
      ok: false,
      bloco: "corpo",
      mensagem: `Escolha pelo menos ${NM} módulos (tem ${s.mod_sel.length}).`,
    };
  if (s.mod_sel.length > NM_MAX)
    return {
      ok: false,
      bloco: "corpo",
      mensagem: `Máximo de ${NM_MAX} módulos.`,
    };
  return { ok: true };
}
