import "server-only";
import { barradosDoLog, type Progresso } from "@/lib/jobs/estado";
import { linhasDoLog } from "@/lib/preparacao/fila";
import { textosDe } from "@/lib/revisao/consultas";
import { atual } from "@/lib/revisao/regras";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { PedidoAvulso } from "@/lib/preparacao/rotas";
import { detalheDoPedido } from "./regras";
import type { Acervo, VideoA } from "./tipos";

const LIMITE = 5000;
const STATUS = new Set(["pendente", "aprovado", "reprovado"]);

/** Tudo o que a creator gravou e o que virou disso (lido com o RLS), para o Acervo filtrar e somar no app. */
export async function acervoDaCreator(creatorId: string): Promise<Acervo> {
  const sb = await criarClienteServidor();
  const [ss, bs, js, vs, ps] = await Promise.all([
    sb.from("sessoes").select("id, tipo, status, produto_id, config, created_at, is_teste, na_lixeira_em").eq("creator_id", creatorId).is("deleted_at", null).limit(LIMITE),
    sb.from("brutos").select("id, sessao_id, nome, tamanho_bytes, duracao_s, status, created_at, arquivo_apagado_em, na_lixeira_em, meta").eq("creator_id", creatorId).is("deleted_at", null).limit(LIMITE),
    sb.from("jobs").select("id, sessao_id, status, etapa, progresso, iniciado_em, proxima_em, created_at, terminado_em, motivo, log").eq("creator_id", creatorId).is("deleted_at", null).limit(LIMITE),
    sb
      .from("videos")
      .select("id, sessao_id, job_id, n, nome, status, postado_em, textos, r2_key, capa_r2_key, arquivo_apagado_em, created_at")
      .eq("creator_id", creatorId)
      .eq("arquivado", false)
      .is("na_lixeira_em", null)
      .is("deleted_at", null)
      .limit(LIMITE),
    sb.from("produtos").select("id, nome").eq("creator_id", creatorId),
  ]);
  const nomeProduto = new Map((ps.data ?? []).map((p) => [p.id, p.nome as string]));
  return {
    sessoes: (ss.data ?? []).map((s) => {
      const cfg = (s.config ?? {}) as { produto_nome?: unknown; modo?: string; pedido?: PedidoAvulso };
      const produto = (s.produto_id && nomeProduto.get(s.produto_id)) || (typeof cfg.produto_nome === "string" ? cfg.produto_nome : s.tipo === "avulso" ? "Vídeo avulso" : "Gravação");
      return { id: s.id, tipo: s.tipo, status: s.status, produto, criadaEm: s.created_at, teste: !!s.is_teste, naLixeira: !!s.na_lixeira_em, detalhe: detalheDoPedido(s.tipo, cfg) };
    }),
    brutos: (bs.data ?? [])
      .filter((b) => !b.na_lixeira_em)
      .map((b) => ({
        id: b.id,
        sessaoId: b.sessao_id,
        nome: b.nome ?? "bruto",
        tamanho: Number(b.tamanho_bytes ?? 0),
        duracaoS: b.duracao_s === null ? null : Number(b.duracao_s),
        status: b.status,
        criadoEm: b.created_at,
        apagado: !!b.arquivo_apagado_em,
        take: !!(b.meta && typeof b.meta === "object" && "take" in (b.meta as object)),
      })),
    jobs: (js.data ?? []).map((j) => ({
      id: j.id,
      sessaoId: j.sessao_id,
      status: j.status,
      etapa: j.etapa,
      progresso: (j.progresso ?? null) as Progresso | null,
      iniciadoEm: j.iniciado_em,
      proximaEm: j.proxima_em,
      criadoEm: j.created_at,
      terminadoEm: j.terminado_em,
      motivo: j.motivo,
      log: linhasDoLog(j.log),
      barrados: barradosDoLog(j.log),
    })),
    videos: (vs.data ?? []).map((v, i): VideoA => {
      const t = textosDe(v.textos);
      return {
        id: v.id,
        sessaoId: v.sessao_id,
        jobId: v.job_id,
        n: v.n ?? i + 1,
        nome: v.nome,
        status: (STATUS.has(v.status) ? v.status : "pendente") as VideoA["status"],
        postadoEm: v.postado_em,
        headline: atual(t.headline),
        legenda: atual(t.legenda),
        hashtags: atual(t.hashtags),
        temArquivo: !!v.r2_key && !v.arquivo_apagado_em,
        temCapa: !!v.capa_r2_key && !v.arquivo_apagado_em,
        criadoEm: v.created_at,
      };
    }),
  };
}
