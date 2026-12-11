import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import { abrirEdicao } from "@/lib/acervo/regras";
import { atual, historiaDe, type Campo, type Slot, type VideoRev } from "./regras";

export interface VideoDaSessao extends VideoRev {
  n: number;
  nome: string | null;
  motivo: string | null;
  fala: string | null;
  duracaoS: number | null;
  temArquivo: boolean;
  temCapa: boolean;
  /** 19: quando ela marcou que postou (null = ainda não). */
  postadoEm?: string | null;
  /** 27: o corpo não cumpre a promessa do gancho (aviso do worker); null = sem aviso. */
  historia?: string | null;
}

const STATUS = new Set(["pendente", "aprovado", "reprovado"]);
const ehSlot = (s: unknown): s is Slot => !!s && typeof s === "object" && Array.isArray((s as Slot).hist) && typeof (s as Slot).i === "number";

export function textosDe(j: unknown): Partial<Record<Campo, Slot>> {
  const o = (j && typeof j === "object" ? j : {}) as Record<string, unknown>;
  const r: Partial<Record<Campo, Slot>> = {};
  for (const c of ["headline", "legenda", "hashtags"] as const) if (ehSlot(o[c])) r[c] = o[c] as Slot;
  return r;
}

/**
 * Vídeos editados de uma edição da sessão (fora da lixeira), na ordem em que o editor numerou. 07h: a sessão pode
 * ter várias edições; abre a pedida (jobId ou "sem-job") ou a mais recente.
 */
export async function videosDaSessao(
  sessaoId: string,
  edicao: string | null = null,
): Promise<{ videos: VideoDaSessao[]; edicoes: { chave: string; numero: number; rotulo: string }[]; atual: string | null; paradas: { id: string; numero: number; status: string; nivel: string }[] }> {
  const sb = await criarClienteServidor();
  const [{ data }, { data: jobs }] = await Promise.all([
    sb
      .from("videos")
      .select("id, job_id, n, nome, status, motivo, fala, duracao_s, textos, r2_key, capa_r2_key, arquivo_apagado_em, postado_em")
      .eq("sessao_id", sessaoId)
      .is("deleted_at", null)
      .is("na_lixeira_em", null)
      .neq("status", "barrado") // 08b: barrado só aparece para o operador, nos detalhes técnicos
      .order("n", { ascending: true, nullsFirst: false }),
    sb.from("jobs").select("id, created_at, status, nivel, worker, motivo").eq("sessao_id", sessaoId).is("deleted_at", null),
  ]);
  const linhas = data ?? [];
  const r = abrirEdicao(
    linhas.map((v) => ({ id: v.id, jobId: v.job_id })),
    (jobs ?? []).map((j) => ({ id: j.id, criadoEm: j.created_at, status: j.status, nivel: j.nivel, worker: j.worker, motivo: j.motivo })),
    edicao,
  );
  const desta = new Set(r.ids);
  const videos = linhas
    .filter((v) => desta.has(v.id))
    .map((v, i) => ({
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
      postadoEm: v.postado_em ?? null,
      historia: historiaDe(v.textos),
    }));
  return { videos, edicoes: r.edicoes, atual: r.atual, paradas: r.paradas };
}

export interface VideoParaPostar {
  id: string;
  n: number;
  nome: string | null;
  headline: string;
  legenda: string;
  hashtags: string;
  postadoEm: string | null;
  temArquivo: boolean;
  temCapa: boolean;
}
export interface GrupoVideos {
  sessaoId: string;
  produto: string;
  data: string;
  videos: VideoParaPostar[];
}

/** Aba Vídeos: os aprovados da creator, agrupados por gravação (mais recente primeiro). */
export async function videosDaCreator(creatorId: string): Promise<GrupoVideos[]> {
  const sb = await criarClienteServidor();
  const { data: vs } = await sb
    .from("videos")
    .select("id, n, nome, sessao_id, textos, postado_em, r2_key, capa_r2_key, arquivo_apagado_em")
    .eq("creator_id", creatorId)
    .eq("status", "aprovado")
    .eq("arquivado", false)
    .is("deleted_at", null)
    .limit(2000);
  if (!vs?.length) return [];
  const ids = [...new Set(vs.map((v) => v.sessao_id))];
  const { data: ss } = await sb.from("sessoes").select("id, created_at, config, produto_id").in("id", ids).is("deleted_at", null);
  const pids = [...new Set((ss ?? []).map((s) => s.produto_id).filter((x): x is string => !!x))];
  const { data: ps } = pids.length ? await sb.from("produtos").select("id, nome").in("id", pids) : { data: [] };
  const nomeProduto = new Map((ps ?? []).map((p) => [p.id, p.nome as string]));
  const grupos = new Map<string, GrupoVideos>();
  for (const s of ss ?? []) {
    const cfg = (s.config ?? {}) as { produto_nome?: unknown };
    grupos.set(s.id, {
      sessaoId: s.id,
      produto: (s.produto_id && nomeProduto.get(s.produto_id)) || (typeof cfg.produto_nome === "string" ? cfg.produto_nome : "Gravação"),
      data: s.created_at,
      videos: [],
    });
  }
  for (const [i, v] of vs.entries()) {
    const t = textosDe(v.textos);
    grupos.get(v.sessao_id)?.videos.push({
      id: v.id,
      n: v.n ?? i + 1,
      nome: v.nome,
      headline: atual(t.headline),
      legenda: atual(t.legenda),
      hashtags: atual(t.hashtags),
      postadoEm: v.postado_em,
      temArquivo: !!v.r2_key && !v.arquivo_apagado_em,
      temCapa: !!v.capa_r2_key && !v.arquivo_apagado_em,
    });
  }
  return [...grupos.values()]
    .filter((g) => g.videos.length)
    .map((g) => ({ ...g, videos: g.videos.sort((a, b) => a.n - b.n) }))
    .sort((a, b) => b.data.localeCompare(a.data));
}
