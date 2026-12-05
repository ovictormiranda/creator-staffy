// Itens da agenda de um período: ocorrências dos compromissos + gravações antigas do protótipo, sem duplicar.
import { itensLegado, sessaoFeita } from "./legado";
import { expandir, type StatusOcorrencia } from "./recorrencia";
import type { TipoCompromisso } from "./rotas";
import { paraUtc, partesLocais, somarDias } from "./tempo";

export interface SerieAgenda {
  id: string;
  tipo: TipoCompromisso;
  titulo: string;
  produtoId: string | null;
  sessaoId: string | null;
  visibilidade: "equipe" | "so_eu";
  avisoMin: number | null;
  inicio: Date;
  fim: Date;
  diaInteiro: boolean;
  rrule: string | null;
}
export interface ExcecaoAgenda {
  serieId: string;
  inicioOriginal: Date;
  novoInicio?: Date;
  novoFim?: Date;
  status?: StatusOcorrencia;
  /** Sessão preparada para esta ocorrência (gravação que se repete). */
  sessaoId?: string | null;
}
export interface ItemAgenda {
  chave: string;
  dia: string;
  tipo: TipoCompromisso;
  titulo: string;
  inicio: Date | null;
  fim: Date | null;
  diaInteiro: boolean;
  status: StatusOcorrencia | null;
  movida: boolean;
  visibilidade: "equipe" | "so_eu";
  avisoMin: number | null;
  produtoId: string | null;
  origem: "compromisso" | "legado";
  serieId?: string;
  inicioOriginal?: Date;
  recorrente: boolean;
  feita: boolean;
  /** Sessão de preparação ligada a este item (da série, da ocorrência ou do protótipo). */
  sessaoId: string | null;
  /** Etapa dessa sessão (preparando, pronto, gravando, bruto, gravado…). */
  sessaoStatus: string | null;
}

export function montarPeriodo(a: {
  series: SerieAgenda[];
  excecoes: ExcecaoAgenda[];
  legado: { dia: string; itens: unknown }[];
  produtos: { id: string; legadoId: string | null }[];
  sessoes: { id: string; legadoId: string | null; status: string }[];
  de: string;
  ate: string;
}): ItemAgenda[] {
  const de = paraUtc(a.de, "00:00");
  const ate = paraUtc(somarDias(a.ate, 1), "00:00");
  const statusSessao = new Map(a.sessoes.map((s) => [s.id, s.status]));
  const itens: ItemAgenda[] = [];
  for (const s of a.series) {
    const exc = a.excecoes.filter((e) => e.serieId === s.id);
    for (const o of expandir(s, exc, de, ate)) {
      const sessaoId = s.rrule
        ? (exc.find(
            (e) => e.inicioOriginal.getTime() === o.inicioOriginal.getTime(),
          )?.sessaoId ?? null)
        : s.sessaoId;
      itens.push({
        chave: `${s.id}:${o.inicioOriginal.getTime()}:${o.movida ? "m" : "o"}`,
        dia: partesLocais(o.inicio).dia,
        tipo: s.tipo,
        titulo: s.titulo,
        inicio: o.inicio,
        fim: o.fim,
        diaInteiro: s.diaInteiro,
        status: o.status,
        movida: o.movida,
        visibilidade: s.visibilidade,
        avisoMin: s.avisoMin,
        produtoId: s.produtoId,
        origem: "compromisso",
        serieId: s.id,
        inicioOriginal: o.inicioOriginal,
        recorrente: !!s.rrule,
        feita:
          s.tipo === "gravacao" &&
          (o.status === "aconteceu" ||
            (!!sessaoId && sessaoFeita(statusSessao.get(sessaoId)))),
        sessaoId,
        sessaoStatus: sessaoId ? (statusSessao.get(sessaoId) ?? null) : null,
      });
    }
  }
  const gravacoesNovas = new Set(
    itens
      .filter((i) => i.tipo === "gravacao" && i.produtoId)
      .map((i) => `${i.dia}|${i.produtoId}`),
  );
  const produtoPorLegado = new Map(
    a.produtos.filter((p) => p.legadoId).map((p) => [p.legadoId!, p.id]),
  );
  const sessaoPorLegado = new Map(
    a.sessoes.filter((s) => s.legadoId).map((s) => [s.legadoId!, s.id]),
  );
  for (const l of itensLegado(
    a.legado.filter((d) => d.dia >= a.de && d.dia <= a.ate),
    produtoPorLegado,
    sessaoPorLegado,
  )) {
    if (l.produtoId && gravacoesNovas.has(`${l.dia}|${l.produtoId}`)) continue;
    itens.push({
      chave: `legado:${l.dia}:${l.id}`,
      dia: l.dia,
      tipo: "gravacao",
      titulo: l.nome,
      inicio: null,
      fim: null,
      diaInteiro: true,
      status: null,
      movida: false,
      visibilidade: "equipe",
      avisoMin: null,
      produtoId: l.produtoId,
      origem: "legado",
      recorrente: false,
      feita: l.sessaoIds.some((id) => sessaoFeita(statusSessao.get(id))),
      sessaoId: l.sessaoIds.at(-1) ?? null,
      sessaoStatus: l.sessaoIds.length
        ? (statusSessao.get(l.sessaoIds.at(-1)!) ?? null)
        : null,
    });
  }
  return itens.sort(
    (x, y) =>
      x.dia.localeCompare(y.dia) ||
      (x.inicio ? 1 : 0) - (y.inicio ? 1 : 0) ||
      (x.inicio?.getTime() ?? 0) - (y.inicio?.getTime() ?? 0),
  );
}

/** Gravações programadas × feitas por dia, de segunda a domingo. Canceladas e o lugar original das adiadas não contam. */
export function resumoSemana(
  itens: Pick<ItemAgenda, "dia" | "tipo" | "status" | "movida" | "feita">[],
  segunda: string,
): { dia: string; programadas: number; feitas: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const dia = somarDias(segunda, i);
    const g = itens.filter(
      (x) =>
        x.dia === dia &&
        x.tipo === "gravacao" &&
        x.status !== "cancelado" &&
        !(x.status === "adiado" && !x.movida),
    );
    return {
      dia,
      programadas: g.length,
      feitas: g.filter((x) => x.feita).length,
    };
  });
}
