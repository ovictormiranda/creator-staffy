import "server-only";
import { barradosDoLog, type Progresso } from "@/lib/jobs/estado";
import { linhasDoLog } from "@/lib/preparacao/fila";
import { textosDe } from "@/lib/revisao/consultas";
import { atual } from "@/lib/revisao/regras";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { PedidoAvulso } from "@/lib/preparacao/rotas";
import { detalheDoPedido } from "./regras";
import { lerTudo } from "./paginar";
import type { Acervo, BrutoA, JobA, VideoA } from "./tipos";

const COLUNAS_BRUTO =
  "id, sessao_id, nome, tamanho_bytes, duracao_s, status, created_at, arquivo_apagado_em, na_lixeira_em, meta";
const COLUNAS_JOB =
  "id, sessao_id, status, etapa, progresso, iniciado_em, proxima_em, created_at, terminado_em, motivo, log, nivel, custo_ia_usd";

type LinhaBruto = {
  id: string;
  sessao_id: string;
  nome: string | null;
  tamanho_bytes: number | null;
  duracao_s: number | null;
  status: string;
  created_at: string;
  arquivo_apagado_em: string | null;
  meta: unknown;
};
type LinhaJob = {
  id: string;
  sessao_id: string;
  status: string;
  etapa: string | null;
  progresso: unknown;
  iniciado_em: string | null;
  proxima_em: string | null;
  created_at: string;
  terminado_em: string | null;
  motivo: string | null;
  log: unknown;
  nivel: string;
  custo_ia_usd: number | string | null;
};

const paraBruto = (b: LinhaBruto): BrutoA => ({
  id: b.id,
  sessaoId: b.sessao_id,
  nome: b.nome ?? "bruto",
  tamanho: Number(b.tamanho_bytes ?? 0),
  duracaoS: b.duracao_s === null ? null : Number(b.duracao_s),
  status: b.status,
  criadoEm: b.created_at,
  apagado: !!b.arquivo_apagado_em,
  take: !!(
    b.meta &&
    typeof b.meta === "object" &&
    "take" in (b.meta as object)
  ),
});
const paraJob = (j: LinhaJob): JobA => ({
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
  nivel: j.nivel === "pro_max" ? "pro_max" : "pro",
  custoIaUsd: Number(j.custo_ia_usd ?? 0),
  log: linhasDoLog(j.log),
  barrados: barradosDoLog(j.log),
});
const STATUS = new Set(["pendente", "aprovado", "reprovado", "barrado"]);

/** 07h: só para o operador — o último pedido de edição da sessão, os brutos e o pedido/montagem. */
export async function detalhesDaSessao(
  sessaoId: string,
): Promise<{
  job: JobA | null;
  brutos: BrutoA[];
  detalhe: string;
  barrados: VideoA[];
}> {
  const sb = await criarClienteServidor();
  const [s, bs, js] = await Promise.all([
    sb.from("sessoes").select("tipo, config").eq("id", sessaoId).maybeSingle(),
    sb
      .from("brutos")
      .select(COLUNAS_BRUTO)
      .eq("sessao_id", sessaoId)
      .is("deleted_at", null),
    sb
      .from("jobs")
      .select(COLUNAS_JOB)
      .eq("sessao_id", sessaoId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);
  const cfg = (s.data?.config ?? {}) as {
    modo?: string;
    pedido?: PedidoAvulso;
  };
  const job = js.data?.[0] ? paraJob(js.data[0]) : null;
  const { data: bv } = job
    ? await sb
        .from("videos")
        .select("id, n, motivo, capa_r2_key")
        .eq("job_id", job.id)
        .eq("status", "barrado")
        .is("deleted_at", null)
        .is("na_lixeira_em", null)
        .order("n")
    : { data: [] };
  return {
    barrados: (bv ?? []).map((v) => ({
      id: v.id,
      sessaoId,
      jobId: job!.id,
      n: v.n ?? 0,
      nome: null,
      status: "barrado" as const,
      motivo: v.motivo,
      postadoEm: null,
      headline: "",
      legenda: "",
      hashtags: "",
      temArquivo: true,
      temCapa: !!v.capa_r2_key,
      criadoEm: "",
    })),
    job,
    brutos: (bs.data ?? []).filter((b) => !b.na_lixeira_em).map(paraBruto),
    detalhe: s.data ? detalheDoPedido(s.data.tipo, cfg) : "",
  };
}

/** Tudo o que a creator gravou e o que virou disso (lido com o RLS), para o Acervo filtrar e somar no app. */
export async function acervoDaCreator(creatorId: string): Promise<Acervo> {
  const sb = await criarClienteServidor();
  const [ss, bs, js, vs, ps] = await Promise.all([
    lerTudo((de, ate) =>
      sb
        .from("sessoes")
        .select(
          "id, tipo, status, produto_id, config, created_at, is_teste, na_lixeira_em",
        )
        .eq("creator_id", creatorId)
        .is("deleted_at", null)
        .order("id")
        .range(de, ate),
    ),
    lerTudo((de, ate) =>
      sb
        .from("brutos")
        .select(COLUNAS_BRUTO)
        .eq("creator_id", creatorId)
        .is("deleted_at", null)
        .order("id")
        .range(de, ate),
    ),
    lerTudo((de, ate) =>
      sb
        .from("jobs")
        .select(COLUNAS_JOB)
        .eq("creator_id", creatorId)
        .is("deleted_at", null)
        .order("id")
        .range(de, ate),
    ),
    lerTudo((de, ate) =>
      sb
        .from("videos")
        .select(
          "id, sessao_id, job_id, n, nome, status, motivo, postado_em, textos, r2_key, capa_r2_key, arquivo_apagado_em, created_at",
        )
        .eq("creator_id", creatorId)
        .eq("arquivado", false)
        .is("na_lixeira_em", null)
        .is("deleted_at", null)
        .order("id")
        .range(de, ate),
    ),
    lerTudo((de, ate) =>
      sb
        .from("produtos")
        .select("id, nome")
        .eq("creator_id", creatorId)
        .order("id")
        .range(de, ate),
    ),
  ]);
  const nomeProduto = new Map(ps.map((p) => [p.id, p.nome as string]));
  return {
    sessoes: ss.map((s) => {
      const cfg = (s.config ?? {}) as {
        produto_nome?: unknown;
        modo?: string;
        pedido?: PedidoAvulso;
      };
      const produto =
        (s.produto_id && nomeProduto.get(s.produto_id)) ||
        (typeof cfg.produto_nome === "string"
          ? cfg.produto_nome
          : s.tipo === "avulso"
            ? "Vídeo avulso"
            : "Gravação");
      return {
        id: s.id,
        tipo: s.tipo,
        status: s.status,
        produto,
        criadaEm: s.created_at,
        teste: !!s.is_teste,
        naLixeira: !!s.na_lixeira_em,
        detalhe: detalheDoPedido(s.tipo, cfg),
      };
    }),
    brutos: bs.filter((b) => !b.na_lixeira_em).map(paraBruto),
    jobs: js.map(paraJob),
    videos: vs.map((v, i): VideoA => {
      const t = textosDe(v.textos);
      return {
        id: v.id,
        sessaoId: v.sessao_id,
        jobId: v.job_id,
        n: v.n ?? i + 1,
        nome: v.nome,
        status: (STATUS.has(v.status)
          ? v.status
          : "pendente") as VideoA["status"],
        motivo: v.motivo,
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
