import "server-only";
import type { JobDaSessao } from "@/app/app/sessao/_componentes/JobEstado";
import { criarClienteServidor } from "@/lib/supabase/server";

/** Último pedido de edição da sessão e o sinal de vida do worker (para "Na fila" / "Editando"). */
export async function jobDaSessao(sessaoId: string): Promise<JobDaSessao | null> {
  const sb = await criarClienteServidor();
  const [{ data: j }, { data: sinal }] = await Promise.all([
    sb.from("jobs").select("status, etapa, progresso, iniciado_em, proxima_em").eq("sessao_id", sessaoId).is("deleted_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    sb.rpc("worker_vivo"),
  ]);
  if (!j) return null;
  const { count } = await sb.from("videos").select("id", { count: "exact", head: true }).eq("sessao_id", sessaoId).is("deleted_at", null);
  return {
    status: j.status,
    etapa: j.etapa,
    progresso: (j.progresso ?? null) as JobDaSessao["progresso"],
    iniciadoEm: j.iniciado_em,
    proximaEm: j.proxima_em,
    prontos: count ?? 0,
    sinalEm: sinal ?? null,
    agoraIso: new Date().toISOString(),
  };
}
