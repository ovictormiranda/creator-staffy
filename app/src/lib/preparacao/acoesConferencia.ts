// 26: as ações da conferência do roteiro (guardar o resultado com as marcas; aceitar/recusar uma sugestão).
import { assinatura, lerConferencia, type Conferencia } from "@/lib/conferencia/conferencia";
import type { EventoNovo } from "./acoes";
import { NM_MAX, atual } from "./regras";
import type { ItemGancho, ItemTexto, Modulo, Sessao } from "./tipos";

export function mHist(m: Modulo): Modulo & { hist: ItemTexto[]; i: number } {
  if (!m.hist) {
    m.hist = [{ texto: m.texto, origem: m.origem || "roteiro" }];
    m.i = 0;
  }
  return m as Modulo & { hist: ItemTexto[]; i: number };
}
export function mSet(m: Modulo & { hist: ItemTexto[] }, i: number) {
  m.i = i;
  m.texto = m.hist[i].texto;
}

/** Guarda a conferência e põe nas peças as marcas de papel (para a edição usar depois). */
export function marcarConferencia(s: Sessao, dados: Conferencia) {
  s.conferencia = structuredClone(dados);
  // as marcas valem para os textos avaliados: limpa as antigas e só marca se a conferência é desta versão (índices batem)
  for (const kind of ["ganchos", "ctas"] as const) for (const sl of s[kind] ?? []) for (const h of sl.hist ?? []) semMarca(h);
  for (const m of s.modulos ?? []) semMarca(m);
  if (dados.assinatura !== assinatura(s)) return;
  for (const m of dados.marcas) {
    const marca = { papel: m.papel, exige: m.exige };
    if (m.kind === "modulos") {
      if (s.modulos[m.k]) Object.assign(s.modulos[m.k], marca);
    } else {
      const sl = s[m.kind][m.k];
      if (sl) Object.assign(sl.hist[sl.i], marca);
    }
  }
}

const semMarca = (o: object) => {
  delete (o as { papel?: unknown }).papel;
  delete (o as { exige?: unknown }).exige;
};
export const MUDOU = "Esse item mudou depois da conferência. Confira de novo para ver sugestões novas.";

/** Aceita ou recusa uma sugestão aberta, mexendo em `s` (cópia de `entrada`). Devolve o evento, um aviso (o item mudou), ou null se nada muda. */
export function aceitarSugestao(entrada: Sessao, s: Sessao, id: string, aceitar: boolean): EventoNovo | string | null {
  // valida, mas mexe no próprio objeto da sessão (o zod devolve uma cópia)
  const c = lerConferencia(s.conferencia) ? (s.conferencia as Conferencia) : undefined;
  const sg = c?.sugestoes.find((x) => x.id === id);
  if (!c || !sg || sg.estado !== "aberta") return null;
  const emDia = c.assinatura === assinatura(entrada);
  let k = sg.k;
  // o item avaliado tem de ser o mesmo de agora (outro aparelho ou uma troca pode ter mudado o texto)
  if (aceitar && k !== null) {
    const agora = sg.kind === "modulos" ? (s.mod_sel.includes(k) ? s.modulos[k]?.texto : undefined) : s[sg.kind][k] ? atual(s[sg.kind][k] as { hist: ItemTexto[]; i: number }).texto : undefined;
    if (agora !== sg.atual) return MUDOU;
  }
  if (aceitar) {
    if (sg.kind === "modulos") {
      if (k === null) {
        s.modulos.push({
          texto: sg.texto,
          obrig: false,
          orig: null,
          origem: "conferencia",
          hist: [{ texto: sg.texto, origem: "conferencia" }],
          i: 0,
        });
        k = s.modulos.length - 1;
        if (s.mod_sel.length < NM_MAX) s.mod_sel.push(k);
      } else {
        if (!s.modulos[k]) return null;
        const m = mHist(s.modulos[k]);
        m.hist = m.hist.slice(0, m.i + 1);
        m.hist.push({ texto: sg.texto, origem: "conferencia" });
        semMarca(s.modulos[k]);
        mSet(m, m.hist.length - 1);
      }
    } else {
      const sl = k === null ? undefined : (s[sg.kind][k] as { hist: (ItemGancho | ItemTexto)[]; i: number } | undefined);
      if (!sl) return null;
      const velho = { ...atual(sl) } as ItemGancho;
      semMarca(velho);
      const novo =
        sg.kind === "ganchos"
          ? {
              ...velho,
              texto: sg.texto,
              headline: sg.headline ?? String((velho as ItemGancho).headline ?? ""),
              origem: "conferencia",
              base: velho.texto,
            }
          : { texto: sg.texto, origem: "conferencia" };
      sl.hist = sl.hist.slice(0, sl.i + 1);
      sl.hist.push(novo);
      sl.i = sl.hist.length - 1;
    }
  }
  sg.estado = aceitar ? "aceita" : "recusada";
  // a mudança veio da própria conferência: ela continua valendo
  if (aceitar && emDia) c.assinatura = assinatura(s);
  const alvoId = k === null ? s.id : `${s.id}#${k}`;
  return {
    tipo: aceitar ? "conferencia_aceita" : "conferencia_recusada",
    alvo_tipo: "sessao." + sg.kind,
    alvo_id: alvoId,
    antes: sg.atual || null,
    depois: sg.texto,
  };
}
