import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import { barradosDoLog } from "@/lib/jobs/estado";
import { MODOS } from "./regras";
import type { PedidoAvulso } from "./rotas";

export interface PedidoNaFila {
  jobId: string;
  sessaoId: string;
  produto: string;
  criadoEm: string;
  detalhe: string;
  /** 08a: estado da edição automática. */
  status: string;
  etapa: string | null;
  log: string[];
  barrados: { n: number; motivo: string }[];
  brutos: { id: string; nome: string; tamanho: number }[];
}

/** Pedidos de edição na fila da creator, com os brutos enviados de cada sessão (lidos com o RLS). */
export async function brutosParaEditar(creatorId: string): Promise<PedidoNaFila[]> {
  const supabase = await criarClienteServidor();
  const { data: jobs } = await supabase
    .from("jobs")
    .select("id, sessao_id, created_at, status, etapa, log")
    .eq("creator_id", creatorId)
    .in("status", ["na_fila", "processando", "precisa_ajuda", "erro"])
    .is("deleted_at", null)
    .order("created_at");
  if (!jobs?.length) return [];
  const ids = jobs.map((j) => j.sessao_id);
  const [{ data: sessoes }, { data: brutos }] = await Promise.all([
    supabase.from("sessoes").select("id, tipo, config").in("id", ids),
    supabase.from("brutos").select("id, sessao_id, nome, tamanho_bytes, ordem").in("sessao_id", ids).eq("status", "enviado").is("deleted_at", null).order("ordem"),
  ]);
  const porId = new Map((sessoes ?? []).map((s) => [s.id, s]));
  return jobs.map((j) => {
    const s = porId.get(j.sessao_id);
    const config = (s?.config ?? {}) as { produto_nome?: string; modo?: string; pedido?: PedidoAvulso };
    const o = config.pedido?.o_que;
    const detalhe =
      s?.tipo === "avulso"
        ? `Pedido: ${[o?.cortes && "cortes", o?.audio && "áudio", o?.textos && "textos", o?.curto && "cortes curtos"].filter(Boolean).join(", ") || "sem pedido"}${config.pedido?.obs ? ` · “${config.pedido.obs}”` : ""}`
        : `Montagem: ${(MODOS[config.modo ?? "aleatorio"] ?? MODOS.aleatorio)[0].toLowerCase()}`;
    return {
      jobId: j.id,
      sessaoId: j.sessao_id,
      produto: config.produto_nome ?? "Sessão",
      criadoEm: j.created_at,
      detalhe,
      status: j.status,
      etapa: j.etapa,
      log: linhasDoLog(j.log),
      barrados: barradosDoLog(j.log),
      brutos: (brutos ?? []).filter((b) => b.sessao_id === j.sessao_id).map((b) => ({ id: b.id, nome: b.nome ?? "bruto", tamanho: Number(b.tamanho_bytes ?? 0) })),
    };
  });
}

/** Últimas 5 linhas do log do worker, legíveis ("transcrever · bloco 3"). */
export function linhasDoLog(log: unknown): string[] {
  if (!Array.isArray(log)) return [];
  return log.slice(-5).map((l) => {
    const o = (l ?? {}) as Record<string, unknown>;
    const resto = Object.entries(o)
      .filter(([k, v]) => k !== "etapa" && k !== "em" && (typeof v === "string" || typeof v === "number"))
      .map(([k, v]) => `${k} ${v}`)
      .join(", ");
    return `${String(o.etapa ?? "?")}${resto ? ` · ${resto}` : ""}`;
  });
}
