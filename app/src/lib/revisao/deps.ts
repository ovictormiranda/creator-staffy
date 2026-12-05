import "server-only";
import { serverEnvParcial } from "@/lib/env.server";
import { depsSessaoReais } from "@/lib/preparacao/deps";
import { chamarClaude } from "@/lib/ia/claude";
import { childLogger } from "@/lib/logger";
import type { Json } from "@/lib/supabase/database.types";
import { criarClienteServidor } from "@/lib/supabase/server";
import { atual, type Slot } from "./regras";
import type { DepsVideos } from "./rotas";

const falhou = (error: { code?: string; message?: string } | null) => {
  if (error)
    throw Object.assign(new Error(error.message ?? "erro"), {
      code: error.code,
    });
};

/** Com o cliente de quem está logado: as funções do banco conferem papel e etapa. */
export function depsVideosReais(): DepsVideos {
  const sessao = depsSessaoReais();
  const { ANTHROPIC_MODEL } = serverEnvParcial(["ANTHROPIC_MODEL"]);
  return {
    usuario: sessao.usuario,
    creatorAtual: sessao.creatorAtual,
    async revisar(videoId, status, motivo, tempoMs) {
      const sb = await criarClienteServidor();
      falhou(
        (
          await sb.rpc("revisar_video", {
            p_video: videoId,
            p_status: status,
            p_motivo: motivo,
            p_tempo_ms: tempoMs,
          })
        ).error,
      );
    },
    async textos(videoId, campo, slot, evento) {
      const sb = await criarClienteServidor();
      falhou(
        (
          await sb.rpc("textos_video", {
            p_video: videoId,
            p_campo: campo,
            p_slot: slot as unknown as Json,
            p_evento: (evento ?? null) as Json,
          })
        ).error,
      );
    },
    async postar(ids, em) {
      const sb = await criarClienteServidor();
      const { data, error } = await sb.rpc("postar_videos", {
        p_videos: ids,
        p_em: em,
      });
      falhou(error);
      return data ?? 0;
    },
    async iniciar(sessaoId) {
      const sb = await criarClienteServidor();
      falhou((await sb.rpc("iniciar_revisao", { p_sessao: sessaoId })).error);
    },
    async concluir(sessaoId) {
      const sb = await criarClienteServidor();
      falhou((await sb.rpc("concluir_revisao", { p_sessao: sessaoId })).error);
    },
    async pausa(sessaoId, pausar) {
      const sb = await criarClienteServidor();
      falhou(
        (
          await sb.rpc("pausa_revisao", {
            p_sessao: sessaoId,
            p_pausar: pausar,
          })
        ).error,
      );
    },
    async contextoIa(videoId, campo) {
      const sb = await criarClienteServidor();
      const { data: v } = await sb
        .from("videos")
        .select("creator_id, sessao_id, fala, textos")
        .eq("id", videoId)
        .maybeSingle();
      if (!v) return null;
      const { data: s } = await sb
        .from("sessoes")
        .select("produto_id, config")
        .eq("id", v.sessao_id)
        .maybeSingle();
      const { data: p } = s?.produto_id
        ? await sb
            .from("produtos")
            .select("nome, nicho")
            .eq("id", s.produto_id)
            .maybeSingle()
        : { data: null };
      const slot = ((v.textos ?? {}) as unknown as Record<string, Slot>)[campo];
      const { data: eds } = await sb
        .from("eventos")
        .select("antes, depois")
        .eq("creator_id", v.creator_id)
        .eq("alvo_tipo", "video")
        .eq("tipo", "editar")
        .order("criado_em", { ascending: false })
        .limit(30);
      const edicoes = (eds ?? [])
        .filter((e) => (e.depois as { campo?: string } | null)?.campo === campo)
        .slice(0, 8)
        .map((e) => ({
          antes: String(e.antes ?? ""),
          depois: String((e.depois as { texto?: string }).texto ?? ""),
        }));
      return {
        creatorId: v.creator_id,
        nicho: (p as { nicho?: string } | null)?.nicho ?? "moda",
        produto:
          (p as { nome?: string } | null)?.nome ??
          String(
            (s?.config as { produto_nome?: string } | null)?.produto_nome ??
              "produto",
          ),
        fala: v.fala ?? "",
        atual: atual(slot),
        vistos: [...(slot?.hist ?? []), ...(slot?.alts ?? [])],
        edicoes,
      };
    },
    async registrarIa(creatorId) {
      const sb = await criarClienteServidor();
      const { data, error } = await sb.rpc("registrar_pedido_ia", {
        p_creator: creatorId,
        p_tipo: "texto_video",
      });
      falhou(error);
      return data === true;
    },
    chamar: chamarClaude,
    temIa: () => !!process.env.ANTHROPIC_API_KEY,
    modelo: ANTHROPIC_MODEL,
    log: childLogger({ rota: "api/videos" }),
  };
}
