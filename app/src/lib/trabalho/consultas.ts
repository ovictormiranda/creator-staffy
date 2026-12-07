import "server-only";
import { lerTudo } from "@/lib/acervo/paginar";
import { paraUtc, somarDias } from "@/lib/agenda/tempo";
import { criarClienteServidor } from "@/lib/supabase/server";
import { blocosDaSessao, type Bloco, type EtapaTrabalho, type Ponto, type SessaoTempo } from "./blocos";

/** 23: blocos de trabalho que tocam o período (datas locais, inclusive), com o RLS de quem pede. */
export async function trabalhoDoPeriodo(creatorId: string, de: string, ate: string): Promise<Bloco[]> {
  const sb = await criarClienteServidor();
  const ini = paraUtc(de, "00:00").toISOString();
  const fim = paraUtc(somarDias(ate, 1), "00:00").toISOString();
  const pontos = await lerTudo((a, b) =>
    sb.from("trabalho").select("sessao_id, etapa, inicio, fim").eq("creator_id", creatorId).gte("fim", ini).lt("inicio", fim).order("id").range(a, b),
  );
  const colunas = "id, produto_id, tempos, config, updated_at";
  const [vivas, comPonto] = await Promise.all([
    lerTudo((a, b) => sb.from("sessoes").select(colunas).eq("creator_id", creatorId).is("deleted_at", null).eq("is_teste", false).gte("updated_at", ini).lt("created_at", fim).order("id").range(a, b)),
    pontos.length
      ? lerTudo((a, b) => sb.from("sessoes").select(colunas).in("id", [...new Set(pontos.map((p) => p.sessao_id))]).order("id").range(a, b))
      : Promise.resolve([]),
  ]);
  const sessoes = new Map([...vivas, ...comPonto].map((s) => [s.id, s]));
  // todos os pontos dessas sessões (de qualquer dia): decidem se a etapa tem ponto ou vem do intervalo guardado
  const ids = [...sessoes.keys()];
  const daSessao = ids.length
    ? await lerTudo((a, b) => sb.from("trabalho").select("sessao_id, etapa, inicio, fim").in("sessao_id", ids).order("id").range(a, b))
    : [];
  const todosPontos: Ponto[] = daSessao.map((p) => ({ sessaoId: p.sessao_id, etapa: p.etapa as EtapaTrabalho, inicio: p.inicio, fim: p.fim }));
  const iniMs = Date.parse(ini);
  const fimMs = Date.parse(fim);
  return [...sessoes.values()]
    .flatMap((s) => {
      const config = (s.config ?? {}) as { pausas?: SessaoTempo["t"]["pausas"] };
      const st: SessaoTempo = { id: s.id, produtoId: s.produto_id, atualizadaEm: s.updated_at, t: { ...((s.tempos ?? {}) as SessaoTempo["t"]), pausas: config.pausas } };
      return blocosDaSessao(st, todosPontos);
    })
    .filter((b) => b.fim > iniMs && b.inicio < fimMs)
    .sort((a, b) => a.inicio - b.inicio);
}
