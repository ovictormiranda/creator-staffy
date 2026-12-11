import type { Logger } from "pino";
import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import { escolherExemplos } from "@/lib/curadoria/exemplos";
import { blocoFormato, formatoDoRoteiro, limparCores, validarFormato } from "@/lib/curadoria/formatos";
import { gerarCuradoria, IaInutil } from "@/lib/curadoria/gerar";
import { temTamanhos } from "@/lib/preparacao/produtos";
import { TIPOS, tipoDoPlaybook } from "@/lib/curadoria/playbook";
import { promptGanchoUnico } from "@/lib/curadoria/prompts";
import { atual } from "@/lib/preparacao/regras";
import type { Curadoria, RoteiroProduto, Sessao } from "@/lib/preparacao/tipos";
import { itemGancho, itemTexto, lerJson, promptItem, type TipoItem } from "./prompts";

export type TipoIa = TipoItem | "roteiro";
export const TIPOS_IA: readonly TipoIa[] = ["gancho", "modulo", "cta", "roteiro"];
export const LIMITE_ITEM_MS = 15_000;
export const LIMITE_ROTEIRO_MS = 45_000;

export interface DepsIa {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{ id: string; papel: "dona" | "mentora" | "operador" } | null>;
  temIa(): boolean;
  /** Registra o pedido no limite por pessoa; false = passou do limite. */
  registrar(creatorId: string, tipo: TipoIa): Promise<boolean>;
  sessao(id: string): Promise<{ creatorId: string; sessao: Sessao; roteiro: RoteiroProduto | null } | null>;
  produto(id: string): Promise<{ id: string; nome: string; nicho: string; montandoIa?: boolean; cores?: string[] } | null>;
  roteiroAtual(produtoId: string): Promise<RoteiroProduto | null>;
  curadoria(creatorId: string, nicho: string): Promise<Curadoria>;
  /** Últimas edições de texto feitas por quem é dona da creator (o "jeito dela"). */
  edicoesDaDona(creatorId: string): Promise<{ antes: string; depois: string }[]>;
  /** 18: frases dos roteiros recentes dela em outros produtos. */
  historico(creatorId: string, excetoProdutoId: string): Promise<string[]>;
  /** 24: ganchos, módulos e CTAs das curadorias deste produto (ciclo novo não repete o que ela já gravou). */
  historicoDoProduto(creatorId: string, produtoId: string): Promise<string[]>;
  gravarRoteiro(creatorId: string, produtoId: string, origem: "ia", conteudo: RoteiroProduto): Promise<void>;
  chamar(modelo: string, prompt: string, limiteMs: number, maxTokens: number): Promise<string>;
  modelos: { item: string; roteiro: string };
  log: Pick<Logger, "info" | "warn" | "error">;
}

const esquemas = {
  item: z.strictObject({ sessaoId: z.uuid() }),
  // 24: novo = ciclo novo de um produto que já tem curadoria (gera outra, sem repetir os ganchos dele)
  roteiro: z.strictObject({ produtoId: z.uuid(), novo: z.boolean().optional(), formato: z.string().max(30).optional(), coresModo: z.string().max(10).optional() }),
};
const KIND = { gancho: "ganchos", cta: "ctas", modulo: "modulos" } as const;

/**
 * POST /api/ia/<tipo>: gancho, modulo, cta (devolve um item para a tela aplicar) e roteiro (grava o roteiro do
 * produto). Pedidos fixos; o prompt é montado aqui com o produto, os exemplos do nicho e o jeito dela de editar.
 */
export async function tratarIa(tipo: TipoIa, req: Request, deps: DepsIa): Promise<Response> {
  const lido = await lerPedidoJson(req, (tipo === "roteiro" ? esquemas.roteiro : esquemas.item) as z.ZodType<Record<string, string> & { novo?: boolean }>);
  if (!lido.ok) return lido.resposta;
  const t0 = Date.now();
  let etapa = "preparar";
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const creator = await deps.creatorAtual();
    if (!creator) return json(404, { erro: "nao_encontrado" });
    if (creator.papel === "mentora") return json(403, { erro: "sem_permissao" });
    if (!deps.temIa()) return json(503, { erro: "sem_ia" });

    if (tipo === "roteiro") {
      const produto = await deps.produto(lido.dados.produtoId);
      if (!produto) return json(404, { erro: "nao_encontrado" });
      const novo = lido.dados.novo === true;
      if (!novo && (await deps.roteiroAtual(produto.id))) return json(200, { ok: true });
      // 09: a curadoria da IA já está sendo montada em segundo plano; não gera outra
      if (produto.montandoIa) return json(409, { erro: "montando" });
      // 28: formato da gravação (Livre quando não veio); combinação que não serve ao produto → 400
      const cores = limparCores(produto.cores);
      const escolha = validarFormato(lido.dados.formato ?? "livre", produto.nicho, cores, lido.dados.coresModo ?? "parte");
      if (!escolha) return json(400, { erro: "formato_invalido" });
      if (!(await deps.registrar(creator.id, "roteiro"))) return json(429, { erro: "limite" });
      const [cur, deOutros, doProduto, edicoes] = await Promise.all([
        deps.curadoria(creator.id, produto.nicho),
        deps.historico(creator.id, produto.id),
        // ciclo novo: as curadorias deste produto também entram (não repetir o que ela já gravou)
        novo ? deps.historicoDoProduto(creator.id, produto.id) : Promise.resolve([]),
        deps.edicoesDaDona(creator.id),
      ]);
      const historico = [...new Set([...doProduto, ...deOutros])].slice(0, 80);
      etapa = "chamar";
      let conteudo: RoteiroProduto;
      try {
        // 18: o mesmo redator da curadoria, numa chamada só (sem crítico: não cabe nos 45 s)
        ({ conteudo } = await gerarCuradoria(
          { produto, imagens: [], curadoria: cur, historico, edicoes, comCritico: false, ganchos: 20, limiteRedatorMs: LIMITE_ROTEIRO_MS, formato: { ...escolha, cores: temTamanhos(produto.nicho) ? cores : [] } },
          { chamar: (m, p, l, t) => deps.chamar(m, p, l, t), modelo: deps.modelos.roteiro, log: deps.log },
        ));
      } catch (e) {
        if (!(e instanceof IaInutil)) throw e;
        deps.log.warn({ evento: "ia_inutil", tipo, tamanho: e.tamanho, ms: Date.now() - t0 });
        return json(502, { erro: "ia" });
      }
      etapa = "gravar";
      await deps.gravarRoteiro(creator.id, produto.id, "ia", conteudo);
      deps.log.info({ evento: "ia_roteiro", ms: Date.now() - t0 });
      return json(200, { ok: true });
    }

    const ctx = await deps.sessao(lido.dados.sessaoId);
    if (!ctx || ctx.creatorId !== creator.id || !ctx.roteiro) return json(404, { erro: "nao_encontrado" });
    if (!(await deps.registrar(creator.id, tipo))) return json(429, { erro: "limite" });
    const s = ctx.sessao;
    const kind = KIND[tipo];
    const atuais = kind === "modulos" ? s.modulos.map((m) => m.texto) : s[kind].map((sl) => atual(sl as { hist: { texto: string }[]; i: number }).texto);
    const [cur, edicoes, historico] = await Promise.all([
      deps.curadoria(creator.id, ctx.roteiro.nicho),
      deps.edicoesDaDona(creator.id),
      tipo === "gancho" ? deps.historico(creator.id, s.produto_id ?? "") : Promise.resolve([]),
    ]);
    etapa = "chamar";
    const bloco = blocoFormato(formatoDoRoteiro(s), limparCores(s.cores_roteiro), (["nao", "parte", "todos"] as const).find((m) => m === s.cores_modo) ?? "nao");
    const prompt =
      tipo === "gancho"
        ? promptGanchoUnico({
            nome: ctx.roteiro.nome,
            nicho: ctx.roteiro.nicho,
            contexto: ctx.roteiro.contexto ?? [],
            atuais,
            historico,
            exemplos: escolherExemplos(ctx.roteiro.nicho, cur, `${s.id}|${atuais.length}`),
            edicoes,
            bloco,
            tiposFaltando: tiposFaltando(s.ganchos.map((sl) => (atual(sl as { hist: { tipo?: string }[]; i: number }) as { tipo?: string }).tipo ?? "")),
          })
        : promptItem(tipo, { produto: ctx.roteiro, atuais, exemplos: cur.exemplos, edicoes, bloco });
    const texto = await deps.chamar(deps.modelos.item, prompt, LIMITE_ITEM_MS, 1000);
    const lidoIa = (tipo === "gancho" ? itemGancho : itemTexto).safeParse(lerJson(texto));
    if (!lidoIa.success) return json(502, { erro: "ia" });
    deps.log.info({ evento: "ia_item", tipo });
    return json(200, { item: { ...lidoIa.data, origem: "ia" } });
  } catch (e) {
    deps.log.warn({ evento: "ia_falha", tipo, etapa, erro: e instanceof Error ? e.name : "?", mensagem: e instanceof Error ? e.message.slice(0, 300) : String(e), ms: Date.now() - t0 });
    return json(502, { erro: "ia" });
  }
}

/** 18: tipos do playbook com menos de 2 ganchos no roteiro; se nenhum faltar, todos. */
function tiposFaltando(tiposAtuais: string[]): string[] {
  const conta = new Map<string, number>();
  for (const t of tiposAtuais) conta.set(tipoDoPlaybook(t), (conta.get(tipoDoPlaybook(t)) ?? 0) + 1);
  const faltam = TIPOS.map((t) => t.nome).filter((n) => (conta.get(n) ?? 0) < 2);
  return faltam.length ? faltam : TIPOS.map((t) => t.nome);
}
