import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Campo, Slot, VideoRev } from "./regras";

export interface VideoDaSessao extends VideoRev {
  n: number;
  nome: string | null;
  motivo: string | null;
  fala: string | null;
  duracaoS: number | null;
  temArquivo: boolean;
  temCapa: boolean;
}

const STATUS = new Set(["pendente", "aprovado", "reprovado"]);
const ehSlot = (s: unknown): s is Slot => !!s && typeof s === "object" && Array.isArray((s as Slot).hist) && typeof (s as Slot).i === "number";

export function textosDe(j: unknown): Partial<Record<Campo, Slot>> {
  const o = (j && typeof j === "object" ? j : {}) as Record<string, unknown>;
  const r: Partial<Record<Campo, Slot>> = {};
  for (const c of ["headline", "legenda", "hashtags"] as const) if (ehSlot(o[c])) r[c] = o[c] as Slot;
  return r;
}

/** Vídeos editados da sessão (fora da lixeira), na ordem em que o editor numerou. */
export async function videosDaSessao(sessaoId: string): Promise<VideoDaSessao[]> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("videos")
    .select("id, n, nome, status, motivo, fala, duracao_s, textos, r2_key, capa_r2_key, arquivo_apagado_em")
    .eq("sessao_id", sessaoId)
    .is("deleted_at", null)
    .order("n", { ascending: true, nullsFirst: false });
  return (data ?? []).map((v, i) => ({
    id: v.id,
    n: v.n ?? i + 1,
    nome: v.nome,
    status: (STATUS.has(v.status) ? v.status : "pendente") as VideoRev["status"],
    motivo: v.motivo,
    fala: v.fala,
    duracaoS: v.duracao_s,
    textos: textosDe(v.textos),
    temArquivo: !!v.r2_key && !v.arquivo_apagado_em,
    temCapa: !!v.capa_r2_key && !v.arquivo_apagado_em,
  }));
}
