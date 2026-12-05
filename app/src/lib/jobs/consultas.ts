import "server-only";
import type { JobDaSessao } from "@/app/app/sessao/_componentes/JobEstado";
import { criarClienteServidor } from "@/lib/supabase/server";

/** Último pedido de edição da sessão e o sinal de vida do worker (para "Na fila" / "Editando"). */
export async function jobDaSessao(
  sessaoId: string,
): Promise<JobDaSessao | null> {
  const sb = await criarClienteServidor();
  const [{ data: j }, { data: sinal }] = await Promise.all([
    sb
      .from("jobs")
      .select("id, status, etapa, progresso, iniciado_em, proxima_em, nivel")
      .eq("sessao_id", sessaoId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    sb.rpc("worker_vivo"),
  ]);
  if (!j) return null;
  // 07h: só os vídeos desta edição (a anterior continua na sessão)
  const { count } = await sb
    .from("videos")
    .select("id", { count: "exact", head: true })
    .eq("job_id", j.id)
    .is("deleted_at", null)
    .is("na_lixeira_em", null)
    .neq("status", "barrado");
  return {
    status: j.status,
    nivel: j.nivel === "pro_max" ? "pro_max" : "pro",
    etapa: j.etapa,
    progresso: (j.progresso ?? null) as JobDaSessao["progresso"],
    iniciadoEm: j.iniciado_em,
    proximaEm: j.proxima_em,
    prontos: count ?? 0,
    sinalEm: sinal ?? null,
    agoraIso: new Date().toISOString(),
  };
}
