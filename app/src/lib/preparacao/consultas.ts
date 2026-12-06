import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import { normalizarRoteiro } from "./roteiro";
import { letraDoNicho } from "./produtos";
import { normalizarFrase } from "@/lib/curadoria/texto";
import type { Curadoria, Exemplo, Formato, RoteiroProduto, Template } from "./tipos";


/** Roteiro mais recente do produto (lido com o RLS), no formato do protótipo. */
export async function roteiroAtual(produtoId: string): Promise<{ id: string; conteudo: RoteiroProduto } | null> {
  const supabase = await criarClienteServidor();
  const [{ data }, { data: produto }] = await Promise.all([
    supabase.from("roteiros").select("id, conteudo").eq("produto_id", produtoId).is("deleted_at", null).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("produtos").select("nome, nicho").eq("id", produtoId).maybeSingle(),
  ]);
  if (!data) return null;
  const conteudo = normalizarRoteiro(data.conteudo, { nome: produto?.nome ?? "", nicho: produto?.nicho ?? "Moda" });
  return conteudo ? { id: data.id, conteudo } : null;
}

/** Curadoria do nicho: as referências da creator valem por cima das globais de mesma chave. */
export async function curadoria(creatorId: string, nicho: string): Promise<Curadoria> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("referencias")
    .select("creator_id, tipo, chave, dados")
    .in("tipo", ["exemplo", "modulo_base", "template", "cta", "formato"])
    .is("deleted_at", null)
    .or(`creator_id.is.null,creator_id.eq.${creatorId}`);
  const porChave = new Map<string, { tipo: string; chave: string; dados: unknown }>();
  for (const r of [...(data ?? [])].sort((a, b) => Number(!!a.creator_id) - Number(!!b.creator_id))) porChave.set(`${r.tipo}:${r.chave}`, r);
  const linhas = [...porChave.values()];
  const de = (tipo: string) => linhas.filter((r) => r.tipo === tipo);
  // 18: exemplos não se substituem — os globais (banco de ganchos) vêm primeiro, os da creator depois
  const daOrigem = (tipo: string, chave: string, daCreator: boolean) =>
    (data ?? []).find((r) => r.tipo === tipo && r.chave === chave && !!r.creator_id === daCreator)?.dados;
  const lista = (v: unknown) => (Array.isArray(v) ? v : []);
  const letra = letraDoNicho(nicho);
  const ordem = (a: { chave: string }, b: { chave: string }) => Number(a.chave) - Number(b.chave) || a.chave.localeCompare(b.chave);
  return {
    exemplos: semRepetir([
      ...lista(daOrigem("exemplo", nicho, false)),
      ...lista(daOrigem("exemplo", nicho, true)),
    ]),
    exemplosDeTodos: semRepetir(
      (data ?? []).filter((r) => r.tipo === "exemplo" && !r.creator_id).flatMap((r) => lista(r.dados)),
    ),
    modulosBase: lista(de("modulo_base").find((r) => r.chave === nicho)?.dados).map(String),
    templates: de("template")
      .sort(ordem)
      .map((r) => r.dados as Template)
      .filter((t) => typeof t?.texto === "string" && String(t.nichos ?? "").includes(letra)),
    ctax: de("cta")
      .sort(ordem)
      .map((r) => (r.dados as { valor?: unknown })?.valor)
      .filter((v): v is string => typeof v === "string"),
    formatos: Object.fromEntries(de("formato").map((r) => [r.chave, r.dados as Formato])),
  };
}

const ehExemplo = (e: unknown): e is Exemplo =>
  !!e && typeof e === "object" && typeof (e as Exemplo).g === "string" && (e as Exemplo).g.trim() !== "" && typeof (e as Exemplo).t === "string";

/** Exemplos válidos, sem repetir a fala (normalizada), na ordem em que vieram. */
function semRepetir(itens: unknown[]): Exemplo[] {
  const vistos = new Set<string>();
  return itens.filter(ehExemplo).filter((e) => {
    const k = normalizarFrase(e.g);
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}
