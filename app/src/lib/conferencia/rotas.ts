// 26: POST /api/ia/conferir — avaliador (critérios fixos) e depois sugestor (no jeito dela). O resultado volta para a
// tela, que guarda na sessão pelo salvamento de sempre.
import type { Logger } from "pino";
import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import { lerJson } from "@/lib/ia/prompts";
import type { Sessao } from "@/lib/preparacao/tipos";
import { assinatura, materialDaSessao, montarConferencia, type Sugestoes } from "./conferencia";
import { promptAvaliador, promptSugestor, respostaAvaliador, respostaSugestor } from "./prompts";

// 60 s + 45 s cabem nos 120 s da função; o avaliador responde um JSON grande (uma marca por item)
export const LIMITE_AVALIADOR_MS = 60_000;
export const LIMITE_SUGESTOR_MS = 45_000;
const TOKENS_AVALIADOR = 8_000;
/** 29: prazo das duas chamadas juntas (a função tem 120 s) e o mínimo que vale chamar o sugestor */
const PRAZO_TOTAL_MS = 110_000;
const MIN_SUGESTOR_MS = 15_000;
const TOKENS_SUGESTOR = 6_000;

export interface DepsConferir {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{ id: string; papel: "dona" | "mentora" | "operador" } | null>;
  temIa(): boolean;
  registrar(creatorId: string, tipo: "conferir"): Promise<boolean>;
  sessao(id: string): Promise<{ creatorId: string; sessao: Sessao; produto: { nome: string; nicho: string } } | null>;
  /** Edições dela e os aceites/recusas das conferências (só para o sugestor). */
  jeitoDela(creatorId: string): Promise<{ antes: string; depois: string; aceitou?: boolean }[]>;
  chamar(modelo: string, prompt: string, limiteMs: number, maxTokens: number): Promise<string>;
  modelo: string;
  agora(): number;
  log: Pick<Logger, "info" | "warn" | "error">;
}

const corpo = z.strictObject({ sessaoId: z.uuid(), assinatura: z.string().max(40).optional() });

export async function tratarConferir(req: Request, deps: DepsConferir): Promise<Response> {
  const lido = await lerPedidoJson(req, corpo);
  if (!lido.ok) return lido.resposta;
  const t0 = deps.agora();
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const creator = await deps.creatorAtual();
    if (!creator) return json(404, { erro: "nao_encontrado" });
    if (creator.papel === "mentora") return json(403, { erro: "sem_permissao" });
    if (!deps.temIa()) return json(503, { erro: "sem_ia" });
    const ctx = await deps.sessao(lido.dados.sessaoId);
    if (!ctx || ctx.creatorId !== creator.id) return json(404, { erro: "nao_encontrado" });
    // só confere a curadoria, e só a versão que a tela mostra (a tela ainda pode estar salvando)
    if (ctx.sessao.status !== "preparando") return json(409, { erro: "fora_da_curadoria" });
    if (lido.dados.assinatura && lido.dados.assinatura !== assinatura(ctx.sessao)) return json(409, { erro: "desatualizada" });
    if (!(await deps.registrar(creator.id, "conferir"))) return json(429, { erro: "limite" });
    const material = materialDaSessao(ctx.sessao);

    let av;
    let bruto: string | null = null;
    try {
      bruto = await deps.chamar(deps.modelo, promptAvaliador(ctx.produto, material), Math.min(LIMITE_AVALIADOR_MS, PRAZO_TOTAL_MS), TOKENS_AVALIADOR);
      av = respostaAvaliador.parse(lerJson(bruto));
    } catch (e) {
      // tamanho e fim dizem se a resposta foi cortada (sem gravar o texto dela no log)
      const fim = bruto === null ? {} : { tamanho: bruto.length, terminou: bruto.trimEnd().endsWith("}") || bruto.trimEnd().endsWith("```") };
      deps.log.warn({ evento: "conferir_avaliador_falhou", erro: e instanceof Error ? e.message : String(e), ...fim });
      return json(502, { erro: "ia" });
    }

    let sug: Sugestoes | null = null;
    // 29: as duas chamadas cabem no prazo total da função; sem tempo, vem só a nota (parcial)
    const resta = PRAZO_TOTAL_MS - (deps.agora() - t0);
    if ((av.problemas.length || av.faltam.length) && resta >= MIN_SUGESTOR_MS) {
      try {
        const jeito = await deps.jeitoDela(creator.id);
        const restaAgora = PRAZO_TOTAL_MS - (deps.agora() - t0);
        if (restaAgora < MIN_SUGESTOR_MS) throw new Error("sem tempo para o sugestor");
        sug = respostaSugestor.parse(lerJson(await deps.chamar(deps.modelo, promptSugestor(ctx.produto, material, av.problemas, av.faltam, jeito), Math.min(LIMITE_SUGESTOR_MS, restaAgora), TOKENS_SUGESTOR)));
      } catch (e) {
        deps.log.warn({ evento: "conferir_sugestor_falhou", erro: e instanceof Error ? e.message : String(e) });
      }
    } else if (!av.problemas.length && !av.faltam.length) sug = { sugestoes: [], novosModulos: [] };

    const conferencia = montarConferencia(av, sug, material, deps.agora(), assinatura(ctx.sessao));
    deps.log.info({ evento: "conferir", nota: conferencia.nota, sugestoes: conferencia.sugestoes.length, parcial: conferencia.parcial, ms: deps.agora() - t0 });
    return json(200, { conferencia });
  } catch (e) {
    deps.log.error({ evento: "conferir_erro", erro: e instanceof Error ? e.message : String(e) });
    return json(500, { erro: "interno" });
  }
}
