// 16: POST /api/produtos/amostra — situação da amostra (recebi/aguardando/antigo) e entregas (vídeo/live).
import type { Logger } from "pino";
import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";

export interface DepsAmostra {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{ id: string; papel: "dona" | "mentora" | "operador" } | null>;
  /** Produto lido com o RLS. */
  produto(id: string): Promise<{ id: string } | null>;
  definir(produtoId: string, controle: "prazo" | "aguardando" | "antigo", recebidoEm: string | null): Promise<void>;
  /** Devolve o id da entrega (para o Desfazer). */
  entregar(creatorId: string, produtoId: string, tipo: "video" | "live", feitoEm: string, amostraId?: string | null): Promise<string>;
  /** 29: a amostra é deste produto? */
  amostraDoProduto(amostraId: string, produtoId: string): Promise<boolean>;
  /** 24: amostra nova do produto; devolve o id. */
  nova(produtoId: string, controle: "prazo" | "aguardando", recebidoEm: string | null): Promise<string>;
  /** false = não achou (ou sem permissão). */
  mudar(amostraId: string, controle: "prazo" | "aguardando", recebidoEm: string | null): Promise<boolean>;
  remover(amostraId: string): Promise<boolean>;
  /** false quando a entrega não existe (ou já foi desfeita). */
  desfazer(entregaId: string): Promise<boolean>;
  /** Dia de hoje em Brasília (AAAA-MM-DD). */
  hoje(): string;
  log: Pick<Logger, "info" | "warn" | "error">;
}

const dia = z.iso.date();
const corpo = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("definir"), produtoId: z.uuid(), controle: z.enum(["prazo", "aguardando", "antigo"]), recebidoEm: dia.optional() }),
  z.object({ acao: z.literal("entregar"), produtoId: z.uuid(), amostraId: z.uuid().optional(), tipo: z.enum(["video", "live"]), feitoEm: dia }),
  z.object({ acao: z.literal("nova"), produtoId: z.uuid(), controle: z.enum(["prazo", "aguardando"]), recebidoEm: dia.optional() }),
  z.object({ acao: z.literal("mudar"), amostraId: z.uuid(), controle: z.enum(["prazo", "aguardando"]), recebidoEm: dia.optional() }),
  z.object({ acao: z.literal("remover"), amostraId: z.uuid() }),
  z.object({ acao: z.literal("desfazer"), entregaId: z.uuid() }),
]);

export async function tratarAmostra(req: Request, deps: DepsAmostra): Promise<Response> {
  const lido = await lerPedidoJson(req, corpo);
  if (!lido.ok) return lido.resposta;
  const d = lido.dados;
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const creator = await deps.creatorAtual();
    if (!creator) return json(404, { erro: "nao_encontrado" });
    if (creator.papel === "mentora") return json(403, { erro: "sem_permissao" });
    const hoje = deps.hoje();
    if (d.acao === "desfazer") {
      if (!(await deps.desfazer(d.entregaId))) return json(404, { erro: "nao_encontrado" });
      deps.log.info({ evento: "amostra_desfeita" });
      return json(200, { ok: true });
    }
    if (d.acao === "mudar" || d.acao === "remover") {
      if (d.acao === "mudar" && d.controle === "prazo" && (!d.recebidoEm || d.recebidoEm > hoje)) return json(400, { erro: "data_invalida" });
      const ok = d.acao === "mudar" ? await deps.mudar(d.amostraId, d.controle, d.controle === "prazo" ? d.recebidoEm! : null) : await deps.remover(d.amostraId);
      if (!ok) return json(404, { erro: "nao_encontrado" });
      deps.log.info({ evento: `amostra_${d.acao}` });
      return json(200, { ok: true });
    }
    if (!(await deps.produto(d.produtoId))) return json(404, { erro: "nao_encontrado" });
    if (d.acao === "nova") {
      if (d.controle === "prazo" && (!d.recebidoEm || d.recebidoEm > hoje)) return json(400, { erro: "data_invalida" });
      const id = await deps.nova(d.produtoId, d.controle, d.controle === "prazo" ? d.recebidoEm! : null);
      deps.log.info({ evento: "amostra_nova", controle: d.controle });
      return json(200, { ok: true, id });
    }
    if (d.acao === "definir") {
      if (d.controle === "prazo" && (!d.recebidoEm || d.recebidoEm > hoje)) return json(400, { erro: "data_invalida" });
      await deps.definir(d.produtoId, d.controle, d.controle === "prazo" ? d.recebidoEm! : null);
      deps.log.info({ evento: "amostra_definida", controle: d.controle });
      return json(200, { ok: true });
    }
    if (d.feitoEm > hoje) return json(400, { erro: "data_invalida" });
    if (d.amostraId && !(await deps.amostraDoProduto(d.amostraId, d.produtoId))) return json(404, { erro: "nao_encontrado" });
    const entregaId = await deps.entregar(creator.id, d.produtoId, d.tipo, d.feitoEm, d.amostraId ?? null);
    deps.log.info({ evento: "amostra_entregue", tipo: d.tipo });
    return json(200, { ok: true, entregaId });
  } catch (e) {
    deps.log.error({ evento: "amostra_erro", erro: e instanceof Error ? e.message : String(e) });
    return json(500, { erro: "interno" });
  }
}
