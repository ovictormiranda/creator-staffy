import "server-only";
import type { JobDaSessao } from "@/app/app/sessao/_componentes/JobEstado";
import { criarClienteServidor } from "@/lib/supabase/server";

/** Último pedido de edição da sessão e o sinal de vida do worker (para "Na fila" / "Editando"). */
export async function jobDaSessao(sessaoId: string): Promise<JobDaSessao | null> {
  const sb = await criarClienteServidor();
  const [{ data: j }, { data: sinal }] = await Promise.all([
    sb.from("jobs").select("status, etapa").eq("sessao_id", sessaoId).is("deleted_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    sb.rpc("worker_vivo"),
  ]);
  if (!j) return null;
  return { status: j.status, etapa: j.etapa, sinalEm: sinal ?? null, agoraIso: new Date().toISOString() };
}
