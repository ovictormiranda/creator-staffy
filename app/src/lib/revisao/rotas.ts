import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import { lerJson } from "@/lib/ia/prompts";
import { dataDoPost, type Campo, type Slot } from "./regras";

export interface ContextoIaVideo {
  creatorId: string;
  nicho: string;
  produto: string;
  fala: string;
  atual: string;
  vistos: string[];
  edicoes: { antes: string; depois: string }[];
}
export interface DepsVideos {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{ id: string; papel: string } | null>;
  revisar(
    videoId: string,
    status: string,
    motivo: string | null,
    tempoMs: number,
  ): Promise<void>;
  textos(
    videoId: string,
    campo: Campo,
    slot: Slot,
    evento: unknown,
  ): Promise<void>;
  postar(videoIds: string[], em: string | null): Promise<number>;
  iniciar(sessaoId: string): Promise<void>;
  concluir(sessaoId: string): Promise<void>;
  pausa(sessaoId: string, pausar: boolean): Promise<void>;
  contextoIa(videoId: string, campo: Campo): Promise<ContextoIaVideo | null>;
  registrarIa(creatorId: string): Promise<boolean>;
  chamar(
    modelo: string,
    prompt: string,
    limiteMs: number,
    maxTokens: number,
  ): Promise<string>;
  temIa(): boolean;
  modelo: string;
  log: { info(o: object): void; error(o: object): void };
}

export type AcaoVideos =
  "revisar" | "textos" | "postar" | "iniciar" | "concluir" | "pausa" | "ia";
export const ACOES_VIDEOS: readonly AcaoVideos[] = [
  "revisar",
  "textos",
  "postar",
  "iniciar",
  "concluir",
  "pausa",
  "ia",
];

const id = z.uuid();
/** Dia que existe e não está no futuro (um dia de folga para o fuso). */
function diaValido(dia: string): boolean {
  const t = Date.parse(`${dia}T12:00:00-03:00`);
  return (
    !Number.isNaN(t) &&
    new Date(t).toISOString().slice(0, 10) === dia &&
    t <= Date.now() + 86_400_000
  );
}
const campo = z.enum(["headline", "legenda", "hashtags"]);
const texto = z.string().max(2200);
const slot = z.strictObject({
  hist: z.array(texto).min(1).max(50),
  i: z.number().int().min(0).max(49),
  alts: z.array(texto).max(50).optional(),
});
const esquemas = {
  revisar: z.strictObject({
    videoId: id,
    status: z.enum(["aprovado", "reprovado", "pendente"]),
    motivo: z.string().max(500).optional(),
    tempoMs: z.number().int().min(0).max(3_600_000),
  }),
  textos: z.strictObject({
    videoId: id,
    campo,
    slot,
    evento: z
      .strictObject({
        acao: z.enum(["trocar", "editar", "ia"]),
        antes: texto,
        depois: texto,
      })
      .optional(),
  }),
  postar: z.strictObject({
    videoIds: z.array(id).min(1).max(200),
    dia: z.iso.date().refine(diaValido).nullable(),
  }),
  iniciar: z.strictObject({ sessaoId: id }),
  concluir: z.strictObject({ sessaoId: id }),
  pausa: z.strictObject({ sessaoId: id, pausar: z.boolean() }),
  ia: z.strictObject({ videoId: id, campo }),
};

// regras do protótipo (app.js:505), por campo
const REGRA: Record<Campo, string> = {
  headline:
    "UMA headline curta pra aparecer escrita no vídeo (até 8 palavras, pode ter 1 emoji no fim)",
  legenda:
    "UMA legenda de post do TikTok (1 a 2 frases curtas, tom de amiga, termina chamando pro carrinho laranja, sem hashtags)",
  hashtags:
    "EXATAMENTE 5 hashtags específicas do produto (nada genérico tipo #fyp ou #modafeminina), separadas por espaço",
};
export function promptTextoVideo(c: Campo, x: ContextoIaVideo): string {
  const eds = x.edicoes
    .slice(-8)
    .map((e) => `- sugestão: ${e.antes}\n  ela deixou: ${e.depois}`)
    .join("\n");
  return (
    `Creator de TikTok Shop, nicho ${x.nicho}, produto "${x.produto}".\nFala do vídeo: "${x.fala}"\n${c} atual: ${x.atual}\n` +
    `Outras opções já vistas (não repita): ${x.vistos.join(" | ")}` +
    (eds ? `\n\nComo ela costuma editar (${c}):\n${eds}` : "") +
    `\n\nEscreva ${REGRA[c]}. Responda só JSON: {"texto":"…"}`
  );
}

/** POST /api/videos/<acao>: revisão dos vídeos, textos, postado e ✨ IA. O banco confere papel e etapa. */
export async function tratarVideos(
  acao: AcaoVideos,
  req: Request,
  deps: DepsVideos,
): Promise<Response> {
  const lido = await lerPedidoJson(
    req,
    esquemas[acao] as z.ZodType<Record<string, unknown>>,
  );
  if (!lido.ok) return lido.resposta;
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const creator = await deps.creatorAtual();
    if (!creator) return json(404, { erro: "nao_encontrado" });
    if (creator.papel === "mentora")
      return json(403, { erro: "sem_permissao" });
    const d = lido.dados as Record<string, never>;
    if (acao === "revisar")
      await deps.revisar(
        d.videoId,
        d.status,
        (d.motivo as string | undefined) ?? null,
        d.tempoMs,
      );
    else if (acao === "textos")
      await deps.textos(d.videoId, d.campo, d.slot, d.evento ?? null);
    else if (acao === "postar")
      return json(200, {
        mudaram: await deps.postar(
          d.videoIds,
          d.dia ? dataDoPost(d.dia) : null,
        ),
      });
    else if (acao === "iniciar") await deps.iniciar(d.sessaoId);
    else if (acao === "concluir") await deps.concluir(d.sessaoId);
    else if (acao === "pausa") await deps.pausa(d.sessaoId, d.pausar);
    else {
      if (!deps.temIa()) return json(503, { erro: "ia_indisponivel" });
      const ctx = await deps.contextoIa(d.videoId, d.campo);
      if (!ctx) return json(404, { erro: "nao_encontrado" });
      if (!(await deps.registrarIa(ctx.creatorId)))
        return json(429, { erro: "limite" });
      const r = lerJson(
        await deps.chamar(
          deps.modelo,
          promptTextoVideo(d.campo, ctx),
          15_000,
          400,
        ),
      ) as { texto?: unknown } | null;
      const t =
        typeof r?.texto === "string" ? r.texto.trim().slice(0, 2200) : "";
      if (!t) return json(502, { erro: "ia_vazia" });
      deps.log.info({ evento: "ia_texto_video", campo: d.campo });
      return json(200, { texto: t });
    }
    return json(200, { ok: true });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "23514") return json(409, { erro: "regra" });
    if (code === "42501") return json(404, { erro: "nao_encontrado" });
    deps.log.error({
      evento: "videos_erro",
      acao,
      code: code ?? "desconhecido",
    });
    return json(500, { erro: "interno" });
  }
}
