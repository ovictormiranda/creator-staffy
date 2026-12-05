import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import { paraJson, type ItemJson } from "./json";
import { montarPeriodo, type ExcecaoAgenda, type SerieAgenda } from "./periodo";
import type { StatusOcorrencia } from "./recorrencia";
import type { TipoCompromisso } from "./rotas";
import { paraUtc, somarDias } from "./tempo";

/** Itens da agenda entre `de` e `ate` (datas locais, inclusive), lidos com o RLS de quem está logado. */
export async function carregarItens(
  creatorId: string,
  de: string,
  ate: string,
): Promise<ItemJson[]> {
  const supabase = await criarClienteServidor();
  const fimJanela = paraUtc(somarDias(ate, 1), "00:00").toISOString();
  const inicioJanela = paraUtc(de, "00:00").toISOString();
  const colunas =
    "id, tipo, titulo, produto_id, sessao_id, visibilidade, aviso_min, inicio, fim, dia_inteiro, rrule, observacao";
  const [c, movidas, a, p, s] = await Promise.all([
    supabase
      .from("compromissos")
      .select(colunas)
      .eq("creator_id", creatorId)
      .is("deleted_at", null)
      .lt("inicio", fimJanela)
      .or(`rrule.not.is.null,fim.gt.${inicioJanela}`),
    // Ocorrências movidas para dentro da janela (a série original pode estar fora dela).
    supabase
      .from("compromisso_ocorrencias")
      .select("compromisso_id")
      .eq("creator_id", creatorId)
      .lt("novo_inicio", fimJanela)
      .gt("novo_fim", inicioJanela),
    supabase
      .from("agenda")
      .select("dia, itens")
      .eq("creator_id", creatorId)
      .is("deleted_at", null)
      .gte("dia", de)
      .lte("dia", ate),
    supabase
      .from("produtos")
      .select("id, legado_id")
      .eq("creator_id", creatorId),
    supabase
      .from("sessoes")
      .select("id, legado_id, status")
      .eq("creator_id", creatorId),
  ]);
  for (const r of [c, movidas, a, p, s])
    if (r.error) throw new Error("não deu para ler a agenda");
  const linhas = [...(c.data ?? [])];
  const faltando = [
    ...new Set((movidas.data ?? []).map((x) => x.compromisso_id)),
  ].filter((id) => !linhas.some((l) => l.id === id));
  if (faltando.length) {
    const extra = await supabase
      .from("compromissos")
      .select(colunas)
      .in("id", faltando)
      .is("deleted_at", null);
    if (extra.error) throw new Error("não deu para ler a agenda");
    linhas.push(...(extra.data ?? []));
  }
  const series: (SerieAgenda & { observacao: string | null })[] = linhas.map(
    (x) => ({
      id: x.id,
      tipo: x.tipo as TipoCompromisso,
      titulo: x.titulo,
      produtoId: x.produto_id,
      sessaoId: x.sessao_id,
      visibilidade: x.visibilidade as "equipe" | "so_eu",
      avisoMin: x.aviso_min,
      inicio: new Date(x.inicio),
      fim: new Date(x.fim),
      diaInteiro: x.dia_inteiro,
      rrule: x.rrule,
      observacao: x.observacao,
    }),
  );
  let excecoes: ExcecaoAgenda[] = [];
  if (series.length) {
    const o = await supabase
      .from("compromisso_ocorrencias")
      .select(
        "compromisso_id, inicio_original, novo_inicio, novo_fim, status, sessao_id",
      )
      .in(
        "compromisso_id",
        series.map((x) => x.id),
      );
    if (o.error) throw new Error("não deu para ler a agenda");
    excecoes = (o.data ?? []).map((x) => ({
      serieId: x.compromisso_id,
      inicioOriginal: new Date(x.inicio_original),
      novoInicio: x.novo_inicio ? new Date(x.novo_inicio) : undefined,
      novoFim: x.novo_fim ? new Date(x.novo_fim) : undefined,
      status: (x.status as StatusOcorrencia | null) ?? undefined,
      sessaoId: x.sessao_id,
    }));
  }
  const itens = montarPeriodo({
    series,
    excecoes,
    legado: (a.data ?? []).map((x) => ({ dia: x.dia, itens: x.itens })),
    produtos: (p.data ?? []).map((x) => ({ id: x.id, legadoId: x.legado_id })),
    sessoes: (s.data ?? []).map((x) => ({
      id: x.id,
      legadoId: x.legado_id,
      status: x.status,
    })),
    de,
    ate,
  });
  const porId = new Map(series.map((x) => [x.id, x]));
  return itens.map((i) =>
    paraJson(i, i.serieId ? porId.get(i.serieId) : undefined),
  );
}
