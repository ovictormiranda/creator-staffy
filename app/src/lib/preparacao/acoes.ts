// Ações da preparação (redutor). Portadas de app.js:113-174, 262, 276-290 (trocar, anterior, salvarEdicao,
// toggleMod, mNovo, mTrocar, ajustaG, corpoBox, cenarioBox, finalizarPrep). Nunca mudam a sessão recebida;
// cada ação devolve a sessão nova, os eventos do DNA e, se for o caso, um aviso para a tela.
import { CORPO, NM_MAX, atual, corpoDe, ngDe, nvidDe, validarFinal } from "./regras";
import type { Corpo, Curadoria, ItemGancho, ItemTexto, Kind, Modulo, RoteiroProduto, Sessao } from "./tipos";
import { assinatura, type Conferencia } from "@/lib/conferencia/conferencia";

export type Acao =
  | { t: "anterior" | "trocar"; kind: Kind; k: number }
  | { t: "editar"; kind: Kind; k: number; valores: { texto: string; headline?: string; acao?: string } }
  | { t: "ia"; kind: Kind; k: number | null; item: ItemGancho | ItemTexto }
  | { t: "modulo"; i: number }
  | { t: "novoModulo"; texto: string }
  | { t: "plano"; cen?: number; modo?: string; corpo?: Corpo; nvid?: number }
  | { t: "ganchoExtra"; formato: string }
  | { t: "finalizar" | "ajustar" | "pausar" | "retomar"; agora: number }
  | { t: "gravar" | "voltarPrep" | "terminei" | "aindaGravando"; agora: number }
  | { t: "feito"; k: string; v: boolean }
  | { t: "cena"; i: number; texto: string }
  // 26: conferência do roteiro — guardar o resultado e aceitar/recusar uma sugestão
  | { t: "conferencia"; dados: Conferencia }
  | { t: "sugestao"; id: string; aceitar: boolean };

export interface EventoNovo {
  tipo: "editar" | "trocar" | "ia" | "plano" | "formato_gancho" | "conferencia_aceita" | "conferencia_recusada";
  alvo_tipo: string;
  alvo_id: string;
  antes: unknown;
  depois: unknown;
}
export interface Contexto {
  roteiro: RoteiroProduto;
  curadoria: Curadoria;
}
export interface Resultado {
  sessao: Sessao;
  eventos: EventoNovo[];
  aviso?: string;
}

export const AVISO_SEM_BANCO = "Acabaram as opções do banco. Use Reescrever com o Staffy.";
export const AVISO_SEM_MODULO = "Sem mais opções prontas. Use Reescrever com o Staffy ou edite.";
export const AVISO_MAX_MODULOS = `Máximo de ${NM_MAX} módulos. Tire um antes.`;
export const AVISO_GANCHOS_BRANCO = "Acabaram os ganchos prontos: escreva ou use Reescrever com o Staffy nos que ficaram em branco.";
export const GANCHO_BRANCO = "[escreva o gancho]";

type Slotado = "ganchos" | "ctas";

function usados(s: Sessao, kind: Slotado) {
  const set = new Set<string>();
  for (const sl of s[kind]) for (const it of sl.hist) set.add(it.texto);
  return set;
}
function pool(r: RoteiroProduto, kind: Slotado): (ItemGancho | ItemTexto)[] {
  if (kind === "ganchos") return [...r.ganchos.map((g) => ({ ...g })), ...(r.ganchos_alt || []).map((g) => ({ ...g }))];
  return [...r.ctas, ...(r.ctas_alt || [])].map((t) => ({ texto: t, origem: "banco" }));
}
function mHist(m: Modulo): Modulo & { hist: ItemTexto[]; i: number } {
  if (!m.hist) {
    m.hist = [{ texto: m.texto, origem: m.origem || "roteiro" }];
    m.i = 0;
  }
  return m as Modulo & { hist: ItemTexto[]; i: number };
}
function mSet(m: Modulo & { hist: ItemTexto[] }, i: number) {
  m.i = i;
  m.texto = m.hist[i].texto;
}
function mPool(c: Contexto) {
  const base = c.curadoria.modulosBase.filter((t) => !/obrigatório/i.test(t));
  return [...c.roteiro.modulos.filter((m) => !m.obrig).map((m) => m.texto), ...base];
}
function ajustaG(s: Sessao, r: RoteiroProduto): string | undefined {
  const alvo = Math.max(1, ngDe(s) - (s.gextra || []).length);
  while (s.ganchos.length > alvo) s.ganchos.pop();
  if (s.ganchos.length < alvo) {
    const us = usados(s, "ganchos");
    for (const g of pool(r, "ganchos")) {
      if (s.ganchos.length >= alvo) break;
      if (us.has(g.texto)) continue;
      us.add(g.texto);
      s.ganchos.push({ hist: [{ ...g }], i: 0 });
    }
  }
  if (s.ganchos.length < alvo) {
    while (s.ganchos.length < alvo) s.ganchos.push({ hist: [{ tipo: "Novo", texto: GANCHO_BRANCO, headline: "", acao: "", origem: "escrito" }], i: 0 });
    return AVISO_GANCHOS_BRANCO;
  }
  return undefined;
}
type Etapa = "prep" | "rec";
/** Sair da tela pausa só a preparação; na gravação ela está no app Câmera, então o tempo segue contando. */
const etapaDe = (s: Sessao): Etapa | null => (s.status === "preparando" ? "prep" : null);
function pausada(s: Sessao, e: Etapa = "prep") {
  const l = s.pausas?.[e] ?? [];
  return l.length > 0 && l[l.length - 1][1] === null;
}
const fechaPausa = (s: Sessao, e: Etapa, agora: number) => {
  const l = s.pausas?.[e];
  if (l?.length && l[l.length - 1][1] === null) l[l.length - 1][1] = agora;
};

function tempoDe(ini: unknown, fimEtapa: unknown, pausas: [number, number | null][] | undefined, agora: number): number {
  if (typeof ini !== "number" || !ini) return 0;
  const fim = typeof fimEtapa === "number" && fimEtapa ? fimEtapa : agora;
  let t = fim - ini;
  for (const [p0, p1] of pausas ?? []) t -= Math.max(0, Math.min(p1 || fim, fim) - p0);
  return Math.max(0, t);
}
/** Tempo de preparação em ms, descontando as pausas (etMs do protótipo). */
export const tempoPreparo = (s: Sessao, agora: number) => tempoDe(s.prep_ini, s.prep_fim, s.pausas?.prep, agora);
/** Tempo de gravação em ms, descontando as pausas (etMs(s, "rec") do protótipo). */
export const tempoGravacao = (s: Sessao, agora: number) => tempoDe(s.rec_ini, s.rec_fim, s.pausas?.rec, agora);
/** Tempo de revisão em ms, descontando as pausas (etMs(s, "val") do protótipo). */
export const tempoRevisao = (s: Sessao, agora: number) => tempoDe(s.val_ini, s.val_fim, s.pausas?.val, agora);

export function aplicar(entrada: Sessao, a: Acao, c: Contexto): Resultado {
  const s = structuredClone(entrada);
  const ev: EventoNovo[] = [];
  const alvo = (kind: string, k?: number) => ({ alvo_tipo: "sessao." + kind, alvo_id: k === undefined ? s.id : `${s.id}#${k}` });
  const igual = (aviso?: string): Resultado => ({ sessao: entrada, eventos: [], aviso });
  // item que não existe mais (outro aparelho encolheu o plano, ou a IA respondeu depois): nada muda
  if ((a.t === "anterior" || a.t === "trocar" || a.t === "editar" || (a.t === "ia" && a.k !== null)) && !s[a.kind]?.[a.k as number]) return igual();

  switch (a.t) {
    case "anterior": {
      if (a.kind === "modulos") {
        const m = mHist(s.modulos[a.k]);
        if (m.i <= 0) return igual();
        mSet(m, m.i - 1);
      } else {
        const sl = s[a.kind][a.k];
        if (sl.i <= 0) return igual();
        sl.i--;
      }
      break;
    }
    case "trocar": {
      if (a.kind === "modulos") {
        const m = mHist(s.modulos[a.k]);
        if (m.i < m.hist.length - 1) {
          mSet(m, m.i + 1);
          break;
        }
        const us = new Set(s.modulos.flatMap((x) => (x.hist ? x.hist.map((h) => h.texto) : [x.texto])));
        const nx = mPool(c).find((t) => !us.has(t));
        if (!nx) return igual(AVISO_SEM_MODULO);
        m.hist.push({ texto: nx, origem: "banco" });
        const antes = m.texto;
        mSet(m, m.hist.length - 1);
        ev.push({ tipo: "trocar", ...alvo("modulos", a.k), antes, depois: nx });
        break;
      }
      const sl = s[a.kind][a.k] as { hist: (ItemGancho | ItemTexto)[]; i: number };
      if (sl.i < sl.hist.length - 1) {
        sl.i++;
        break;
      }
      const us = usados(s, a.kind);
      const nx = pool(c.roteiro, a.kind).find((it) => !us.has(it.texto));
      if (!nx) return igual(AVISO_SEM_BANCO);
      sl.hist.push(nx);
      sl.i = sl.hist.length - 1;
      ev.push({ tipo: "trocar", ...alvo(a.kind, a.k), antes: sl.hist[sl.i - 1].texto, depois: nx.texto });
      break;
    }
    case "editar": {
      const v = a.valores;
      if (a.kind === "modulos") {
        const m = mHist(s.modulos[a.k]);
        if (!v.texto || v.texto === m.texto) return igual();
        ev.push({ tipo: "editar", ...alvo("modulos", a.k), antes: m.texto || null, depois: v.texto });
        if (m.texto === "" && m.hist.length === 1) {
          m.hist[0] = { texto: v.texto, origem: "escrito" };
          mSet(m, 0);
        } else {
          m.hist = m.hist.slice(0, m.i + 1);
          m.hist.push({ texto: v.texto, origem: "editado" });
          mSet(m, m.hist.length - 1);
        }
        break;
      }
      const sl = s[a.kind][a.k] as { hist: ItemGancho[]; i: number };
      const old = atual(sl);
      const it: ItemGancho = { ...old, ...v, origem: "editado", base: old.texto };
      if (it.texto === old.texto && it.headline === old.headline && it.acao === old.acao) return igual();
      ev.push({ tipo: "editar", ...alvo(a.kind, a.k), antes: old.texto, depois: it.texto });
      sl.hist = sl.hist.slice(0, sl.i + 1);
      sl.hist.push(it);
      sl.i = sl.hist.length - 1;
      break;
    }
    case "conferencia": {
      s.conferencia = structuredClone(a.dados);
      for (const m of a.dados.marcas) {
        const marca = { papel: m.papel, exige: m.exige };
        if (m.kind === "modulos") {
          if (s.modulos[m.k]) Object.assign(s.modulos[m.k], marca);
        } else {
          const sl = s[m.kind][m.k];
          if (sl) Object.assign(sl.hist[sl.i], marca);
        }
      }
      break;
    }
    case "sugestao": {
      const c = s.conferencia as Conferencia | undefined;
      const sg = c?.sugestoes.find((x) => x.id === a.id);
      if (!c || !sg || sg.estado !== "aberta") return igual();
      const emDia = c.assinatura === assinatura(entrada);
      let k = sg.k;
      if (a.aceitar) {
        if (sg.kind === "modulos") {
          if (k === null) {
            s.modulos.push({ texto: sg.texto, obrig: false, orig: null, origem: "conferencia", hist: [{ texto: sg.texto, origem: "conferencia" }], i: 0 });
            k = s.modulos.length - 1;
            if (s.mod_sel.length < NM_MAX) s.mod_sel.push(k);
          } else {
            if (!s.modulos[k]) return igual();
            const m = mHist(s.modulos[k]);
            m.hist = m.hist.slice(0, m.i + 1);
            m.hist.push({ texto: sg.texto, origem: "conferencia" });
            mSet(m, m.hist.length - 1);
          }
        } else {
          const sl = k === null ? undefined : (s[sg.kind][k] as { hist: (ItemGancho | ItemTexto)[]; i: number } | undefined);
          if (!sl) return igual();
          const velho = atual(sl);
          const novo =
            sg.kind === "ganchos"
              ? { ...velho, texto: sg.texto, headline: sg.headline ?? String((velho as ItemGancho).headline ?? ""), origem: "conferencia", base: velho.texto }
              : { texto: sg.texto, origem: "conferencia" };
          sl.hist = sl.hist.slice(0, sl.i + 1);
          sl.hist.push(novo);
          sl.i = sl.hist.length - 1;
        }
      }
      sg.estado = a.aceitar ? "aceita" : "recusada";
      ev.push({ tipo: a.aceitar ? "conferencia_aceita" : "conferencia_recusada", ...alvo(sg.kind, k ?? undefined), antes: sg.atual || null, depois: sg.texto });
      // a mudança veio da própria conferência: ela continua valendo
      if (a.aceitar && emDia) c.assinatura = assinatura(s);
      break;
    }
    case "ia": {
      const texto = String(a.item.texto);
      if (a.kind === "modulos") {
        if (a.k === null) {
          s.modulos.push({ texto, obrig: false, orig: null, origem: "ia", hist: [{ texto, origem: "ia" }], i: 0 });
          if (s.mod_sel.length < NM_MAX) s.mod_sel.push(s.modulos.length - 1);
          ev.push({ tipo: "ia", ...alvo("modulos", s.modulos.length - 1), antes: null, depois: texto });
        } else {
          const m = mHist(s.modulos[a.k]);
          const antes = m.texto;
          m.hist.push({ texto, origem: "ia" });
          mSet(m, m.hist.length - 1);
          ev.push({ tipo: "ia", ...alvo("modulos", a.k), antes, depois: texto });
        }
        break;
      }
      if (a.k === null) return igual();
      const sl = s[a.kind][a.k] as { hist: (ItemGancho | ItemTexto)[]; i: number };
      const item =
        a.kind === "ganchos"
          ? { tipo: (a.item as ItemGancho).tipo || "IA", texto, headline: String((a.item as ItemGancho).headline ?? ""), acao: String((a.item as ItemGancho).acao ?? ""), ref: "", origem: "ia" }
          : { texto, origem: "ia" };
      const antes = atual(sl)?.texto;
      sl.hist.push(item);
      sl.i = sl.hist.length - 1;
      ev.push({ tipo: "ia", ...alvo(a.kind, a.k), antes, depois: texto });
      break;
    }
    case "modulo": {
      const m = s.modulos[a.i];
      if (!m || m.obrig) return igual();
      const at = s.mod_sel.indexOf(a.i);
      if (at >= 0) s.mod_sel.splice(at, 1);
      else {
        if (s.mod_sel.length >= NM_MAX) return igual(AVISO_MAX_MODULOS);
        s.mod_sel.push(a.i);
      }
      break;
    }
    case "novoModulo": {
      const texto = a.texto.trim();
      if (!texto) return igual();
      const i = s.modulos.length;
      s.modulos.push({ texto, obrig: false, orig: null, origem: "escrito", hist: [{ texto, origem: "escrito" }], i: 0 });
      if (s.mod_sel.length < NM_MAX) s.mod_sel.push(i);
      ev.push({ tipo: "editar", ...alvo("modulos", i), antes: null, depois: texto });
      break;
    }
    case "plano": {
      let aviso: string | undefined;
      if (a.cen !== undefined && a.cen !== s.cen) {
        ev.push({ tipo: "plano", ...alvo("cen"), antes: s.cen ?? null, depois: a.cen });
        s.cen = a.cen;
        s.modo = a.cen === 1 ? "mesmo" : s.modo && s.modo !== "mesmo" ? s.modo : s.modo || "aleatorio";
      }
      if (a.modo !== undefined && a.modo !== s.modo && s.cen !== 1 && a.modo in CORPO_MODOS) {
        ev.push({ tipo: "plano", ...alvo("modo"), antes: s.modo ?? null, depois: a.modo });
        s.modo = a.modo;
      }
      if (a.corpo !== undefined && a.corpo !== (s.corpo || "12")) {
        const antes = { corpo: s.corpo || "12", nvid: nvidDe(s) };
        s.corpo = a.corpo;
        s.nvid = Math.min(nvidDe(s), CORPO[a.corpo].vmax);
        aviso = ajustaG(s, c.roteiro);
        ev.push({ tipo: "plano", ...alvo("corpo"), antes, depois: { corpo: s.corpo, nvid: s.nvid } });
      }
      if (a.nvid !== undefined && a.nvid !== nvidDe(s)) {
        const antes = { corpo: s.corpo || "12", nvid: nvidDe(s) };
        s.nvid = Math.min(a.nvid, corpoDe(s).vmax);
        aviso = ajustaG(s, c.roteiro) ?? aviso;
        ev.push({ tipo: "plano", ...alvo("nvid"), antes, depois: { corpo: s.corpo || "12", nvid: s.nvid } });
      }
      if (!ev.length) return igual();
      return { sessao: s, eventos: ev, aviso };
    }
    case "ganchoExtra": {
      const f = (c.roteiro.formatos || []).find((x) => x.k === a.formato);
      const F = c.curadoria.formatos[a.formato];
      if (!f?.gancho || !F || F.tipo === "unico") return igual();
      s.gextra = s.gextra || [];
      const usado = s.gextra.some((x) => x.formato === a.formato);
      if (usado) s.gextra = s.gextra.filter((x) => x.formato !== a.formato);
      else s.gextra.push({ ...f.gancho, tipo: F.nome, formato: a.formato, origem: "formato", ref: f.ex ? f.ex.autor : "", link: f.ex ? f.ex.link : "" });
      ev.push({ tipo: "formato_gancho", ...alvo("gextra"), antes: null, depois: { formato: a.formato, on: !usado } });
      break;
    }
    case "finalizar": {
      const v = validarFinal(s);
      if (!v.ok) return igual(v.mensagem);
      fechaPausa(s, "prep", a.agora);
      s.prep_fim = a.agora;
      s.status = "pronto";
      break;
    }
    case "ajustar": {
      if (s.status !== "pronto") return igual();
      s.pausas = s.pausas || {};
      if (s.prep_fim) (s.pausas.prep = s.pausas.prep || []).push([s.prep_fim, a.agora]);
      s.prep_fim = null;
      s.status = "preparando";
      break;
    }
    case "pausar": {
      const e = etapaDe(s);
      if (!e || pausada(s, e)) return igual();
      s.pausas = s.pausas || {};
      (s.pausas[e] = s.pausas[e] || []).push([a.agora, null]);
      break;
    }
    case "retomar": {
      const e = etapaDe(s);
      if (!e || !pausada(s, e)) return igual();
      fechaPausa(s, e, a.agora);
      break;
    }
    case "gravar": {
      if (s.status !== "pronto") return igual();
      if (s.rec_ini && s.rec_fim) {
        s.pausas = s.pausas || {};
        (s.pausas.rec = s.pausas.rec || []).push([s.rec_fim as number, a.agora]);
        s.rec_fim = null;
      } else s.rec_ini = a.agora;
      s.status = "gravando";
      break;
    }
    case "voltarPrep": {
      if (s.status !== "gravando") return igual();
      s.pausas = s.pausas || {};
      fechaPausa(s, "rec", a.agora);
      s.rec_fim = a.agora;
      if (s.prep_fim) (s.pausas.prep = s.pausas.prep || []).push([s.prep_fim, a.agora]);
      s.prep_fim = null;
      s.status = "preparando";
      break;
    }
    case "terminei": {
      if (s.status !== "gravando") return igual();
      s.rec_fim = a.agora;
      s.status = "bruto";
      break;
    }
    case "aindaGravando": {
      if (s.status !== "bruto") return igual();
      s.pausas = s.pausas || {};
      if (s.rec_fim) (s.pausas.rec = s.pausas.rec || []).push([s.rec_fim as number, a.agora]);
      s.rec_fim = null;
      s.status = "gravando";
      break;
    }
    case "feito": {
      // valor explícito: marcar de novo o que o outro aparelho já marcou não desmarca
      if (!!(s.feitos ?? {})[a.k] === a.v) return igual();
      s.feitos = { ...(s.feitos ?? {}), [a.k]: a.v };
      break;
    }
    case "cena": {
      const b = s.beats?.[a.i];
      const texto = a.texto.trim();
      if (!b || !texto || texto === b.o_que) return igual();
      ev.push({ tipo: "editar", ...alvo("beats", a.i), antes: b.o_que, depois: texto });
      b.o_que = texto;
      break;
    }
  }
  return { sessao: s, eventos: ev };
}

const CORPO_MODOS: Record<string, true> = { aleatorio: true, troca: true, mesmo: true, misturar: true };
