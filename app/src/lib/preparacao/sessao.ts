// Sessão no formato plano do protótipo ↔ linha do banco (config/roteiro/tempos, como na migração),
// e as sessões novas (portadas de novaSessao/novaSessaoUnica, app.js:79-92).
import { ehDeLooks, formatoDoRoteiro, limparCores } from "@/lib/curadoria/formatos";
import { NC, NG, NM } from "./regras";
import type { Curadoria, ItemGancho, ItemTexto, RoteiroProduto, Sessao, Slot } from "./tipos";

export const CHAVES_ROTEIRO = ["ganchos", "ctas", "modulos", "mod_sel", "feitos"] as const;
const DA_LINHA = ["id", "status", "produto_id", "tipo"];
const ehTempo = (k: string) => /_(ini|fim)$/.test(k);
type Obj = Record<string, unknown>;

export interface LinhaSessao {
  id: string;
  tipo: string;
  status: string;
  produto_id: string | null;
  config: unknown;
  roteiro: unknown;
  tempos: unknown;
}
export interface PartesSessao {
  status: string;
  config: Obj;
  roteiro: Obj;
  tempos: Obj;
}

const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});

export function juntar(l: LinhaSessao): Sessao {
  const config = obj(l.config);
  const roteiro = obj(l.roteiro);
  return {
    ganchos: [],
    ctas: [],
    modulos: [],
    mod_sel: [],
    ...config,
    ...roteiro,
    ...obj(l.tempos),
    id: l.id,
    // sessões únicas do protótipo foram importadas como "normal" com o tipo no config
    tipo: (typeof config.tipo === "string" ? config.tipo : l.tipo) as Sessao["tipo"],
    status: l.status,
    produto_id: l.produto_id,
  } as Sessao;
}

export function separar(s: Sessao): PartesSessao {
  const config: Obj = {};
  const roteiro: Obj = {};
  const tempos: Obj = {};
  for (const [k, v] of Object.entries(s)) {
    if (DA_LINHA.includes(k)) continue;
    if ((CHAVES_ROTEIRO as readonly string[]).includes(k)) roteiro[k] = v;
    else if (ehTempo(k)) tempos[k] = v;
    else config[k] = v;
  }
  if (s.tipo && s.tipo !== "normal") config.tipo = s.tipo;
  return { status: s.status, config, roteiro, tempos };
}

export type SessaoNova = Omit<Sessao, "id">;

/** 28: a sessão herda o formato do roteiro; os de 3 looks começam em 3 a 4 módulos. */
function doFormato(p: RoteiroProduto): Partial<SessaoNova> {
  const f = formatoDoRoteiro(p as { formato_roteiro?: unknown });
  const cores = limparCores(p.cores_roteiro);
  const modo = typeof p.cores_modo === "string" ? p.cores_modo : "nao";
  // Livre com cores (o padrão de roupa) também leva as cores, para o "Reescrever" continuar usando
  const comCores = cores.length && modo !== "nao" ? { cores_modo: modo, cores_roteiro: cores } : {};
  if (f === "livre") return comCores;
  return {
    formato_roteiro: f,
    cores_modo: modo,
    cores_roteiro: cores,
    ...(ehDeLooks(f) ? { corpo: "34" as const } : {}),
  };
}

export function novaSessao(p: RoteiroProduto, agora: number): SessaoNova {
  const gs: Slot<ItemGancho>[] = p.ganchos.slice(0, NG).map((g) => ({ hist: [{ ...g }], i: 0 }));
  const cs: Slot<ItemTexto>[] = p.ctas.slice(0, NC).map((t) => ({ hist: [{ texto: t, origem: "roteiro" }], i: 0 }));
  const mods = p.modulos.map((m) => ({ texto: m.texto, obrig: !!m.obrig, orig: m.texto }));
  const ob = mods.findIndex((m) => m.obrig);
  const sel: number[] = [];
  for (let i = 0; i < mods.length && sel.length < NM - (ob >= 0 ? 1 : 0); i++) if (i !== ob) sel.push(i);
  if (ob >= 0) sel.push(ob);
  return {
    produto_id: null,
    produto_nome: p.apelido || p.nome,
    status: "preparando",
    prep_ini: agora,
    prep_fim: null,
    rec_ini: null,
    rec_fim: null,
    bruto_min: null,
    val_ini: null,
    val_fim: null,
    videos_aprovados: null,
    ganchos: gs,
    ctas: cs,
    modulos: mods,
    mod_sel: sel,
    feitos: {},
    cen_req: true,
    // 11: já vem 1 cenário, tudo no mesmo canto (o jeito que ela prefere); ela pode mudar no plano
    cen: 1,
    modo: "mesmo",
    corpo: "12",
    nvid: 30,
    ...doFormato(p),
  };
}

export function novaSessaoUnica(p: RoteiroProduto, curadoria: Curadoria, fk: string, agora: number): SessaoNova {
  const f = (p.formatos || []).find((x) => x.k === fk);
  const F = curadoria.formatos[fk];
  if (!f?.roteiro || !F) throw new Error(`formato sem roteiro de cenas: ${fk}`);
  return {
    tipo: "unico",
    formato: fk,
    formato_nome: F.nome,
    produto_id: null,
    produto_nome: (p.apelido || p.nome) + " · " + F.nome,
    status: "preparando",
    prep_ini: agora,
    prep_fim: null,
    rec_ini: null,
    rec_fim: null,
    bruto_min: null,
    val_ini: null,
    val_fim: null,
    videos_aprovados: null,
    beats: f.roteiro.map((b) => ({ ...b, orig: b.o_que })),
    ganchos: [],
    ctas: [],
    modulos: [],
    mod_sel: [],
    feitos: {},
    cen_req: false,
    cen: 1,
    modo: "mesmo",
  };
}
