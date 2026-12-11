import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { RoteiroProduto } from "@/lib/preparacao/tipos";
import { historicoDeRoteiros } from "./historico";

type Cliente = SupabaseClient<Database>;

const textoDe = (v: unknown): string | null => {
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && typeof (v as { valor?: unknown }).valor === "string") return (v as { valor: string }).valor;
  return null;
};

/** Últimas edições de texto feitas por quem é dona da creator (o "jeito dela"), da mais antiga para a mais nova. */
export async function edicoesDaDona(sb: Cliente, creatorId: string): Promise<{ antes: string; depois: string }[]> {
  const { data: donas } = await sb.from("membros").select("user_id").eq("creator_id", creatorId).eq("papel", "dona");
  const ids = (donas ?? []).map((d) => d.user_id);
  if (!ids.length) return [];
  const { data } = await sb
    .from("eventos")
    .select("antes, depois")
    .eq("creator_id", creatorId)
    .eq("tipo", "editar")
    .in("user_id", ids)
    .order("criado_em", { ascending: false })
    .limit(8);
  return (data ?? [])
    .map((e) => ({ antes: textoDe(e.antes), depois: textoDe(e.depois) }))
    .filter((e): e is { antes: string; depois: string } => !!e.antes && !!e.depois)
    .reverse();
}

/** 18: frases dos roteiros mais recentes dela (outros produtos), para o Staffy não repetir. */
export async function historicoDaCreator(sb: Cliente, creatorId: string, excetoProdutoId: string): Promise<string[]> {
  const { data } = await sb
    .from("roteiros")
    .select("produto_id, conteudo")
    .eq("creator_id", creatorId)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(6);
  const conteudos = (data ?? [])
    .filter((r) => r.produto_id !== excetoProdutoId)
    .slice(0, 5)
    .map((r) => r.conteudo as unknown as Partial<RoteiroProduto>)
    .filter((c) => c && typeof c === "object")
    .map((c) => ({
      ganchos: Array.isArray(c.ganchos) ? c.ganchos : [],
      modulos: Array.isArray(c.modulos) ? c.modulos : [],
      ctas: Array.isArray(c.ctas) ? c.ctas : [],
    }));
  return historicoDeRoteiros(conteudos);
}

/** 24: frases das curadorias deste produto (as mais recentes primeiro), para o ciclo novo não repetir. */
export async function historicoDoProduto(sb: Cliente, creatorId: string, produtoId: string): Promise<string[]> {
  const { data } = await sb
    .from("roteiros")
    .select("conteudo")
    .eq("creator_id", creatorId)
    .eq("produto_id", produtoId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(5);
  const conteudos = (data ?? [])
    .map((r) => r.conteudo as unknown as Partial<RoteiroProduto>)
    .filter((c) => c && typeof c === "object")
    .map((c) => ({ ganchos: Array.isArray(c.ganchos) ? c.ganchos : [], modulos: Array.isArray(c.modulos) ? c.modulos : [], ctas: Array.isArray(c.ctas) ? c.ctas : [] }));
  return historicoDeRoteiros(conteudos);
}

/** 26: sugestões da conferência que ela aceitou ou recusou (as mais recentes), para o sugestor aprender o jeito dela. */
export async function decisoesDaConferencia(sb: Cliente, creatorId: string): Promise<{ antes: string; depois: string; aceitou: boolean }[]> {
  // 29: só o que a própria dona decidiu (como em edicoesDaDona); operador testando não ensina o jeito dela
  const { data: donas } = await sb.from("membros").select("user_id").eq("creator_id", creatorId).eq("papel", "dona");
  const ids = (donas ?? []).map((d) => d.user_id);
  if (!ids.length) return [];
  const { data } = await sb
    .from("eventos")
    .select("tipo, antes, depois")
    .eq("creator_id", creatorId)
    .in("user_id", ids)
    .in("tipo", ["conferencia_aceita", "conferencia_recusada"])
    .order("criado_em", { ascending: false })
    .limit(8);
  return (data ?? [])
    .map((e) => ({ antes: textoDe(e.antes), depois: textoDe(e.depois), aceitou: e.tipo === "conferencia_aceita" }))
    .filter((e): e is { antes: string; depois: string; aceitou: boolean } => !!e.antes && !!e.depois)
    .reverse();
}
