import type { Logger } from "pino";
import { limparCores, validarFormato, type EscolhaFormato } from "@/lib/curadoria/formatos";
import { z } from "zod";
import { hojeLocal } from "@/lib/agenda/tempo";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import { copiarRoteiro, normalizarRoteiro, roteiroDoBanco } from "./roteiro";
import { NICHOS, slugUnico, temTamanhos } from "./produtos";
import type { Curadoria, RoteiroProduto } from "./tipos";

export { NICHOS, parecidos, slugUnico } from "./produtos";


export interface DepsMontagem {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{ id: string; papel: "dona" | "mentora" | "operador" } | null>;
  /** Produto lido com o RLS. */
  /** montandoIa (09): curadoria da IA sendo montada em segundo plano agora. */
  produto(id: string): Promise<{ id: string; nome: string; nicho: string; parecidoId: string | null; montandoIa?: boolean } | null>;
  roteiroAtual(produtoId: string): Promise<RoteiroProduto | null>;
  curadoria(creatorId: string, nicho: string): Promise<Curadoria>;
  gravarRoteiro(creatorId: string, produtoId: string, origem: "banco" | "similar" | "ia", conteudo: RoteiroProduto): Promise<void>;
  /** 24: uma curadoria anterior do mesmo produto (lida com o RLS). */
  roteiroAnterior(produtoId: string, roteiroId: string): Promise<RoteiroProduto | null>;
  slugs(creatorId: string): Promise<Set<string>>;
  /** 16: amostra = situação escolhida ao criar (recebi com data, ainda não recebi, antigo). */
  criarProduto(creatorId: string, p: { slug: string; nome: string; nicho: string; parecidoId: string | null; descricao: string | null; amostra: { controle: "prazo" | "aguardando" | "antigo"; recebidoEm: string | null }; cores?: string[]; formatoInicial?: EscolhaFormato }): Promise<string>;
  /** 09: nome e nicho (o slug não muda). */
  editarProduto(creatorId: string, produtoId: string, p: { nome: string; nicho: string; cores?: string[] }): Promise<void>;
  log: Pick<Logger, "info" | "warn" | "error">;
}

async function quem(deps: Pick<DepsMontagem, "usuario" | "creatorAtual">) {
  if (!(await deps.usuario())) return { erro: json(401, { erro: "sem_login" }) };
  const creator = await deps.creatorAtual();
  if (!creator) return { erro: json(404, { erro: "nao_encontrado" }) };
  if (creator.papel === "mentora") return { erro: json(403, { erro: "sem_permissao" }) };
  return { creator };
}

const montar = z
  .object({ produtoId: z.uuid(), de: z.enum(["banco", "parecido", "anterior"]), roteiroId: z.uuid().optional() })
  .refine((x) => x.de !== "anterior" || !!x.roteiroId, "roteiroId");

/** POST /api/roteiro/montar: dá um roteiro ao produto que não tem (do produto parecido ou do banco do nicho). */
export async function tratarMontar(req: Request, deps: DepsMontagem): Promise<Response> {
  const lido = await lerPedidoJson(req, montar);
  if (!lido.ok) return lido.resposta;
  try {
    const q = await quem(deps);
    if (q.erro) return q.erro;
    const produto = await deps.produto(lido.dados.produtoId);
    if (!produto) return json(404, { erro: "nao_encontrado" });
    // 24: ciclo novo com uma curadoria anterior do mesmo produto: vira a atual
    if (lido.dados.de === "anterior") {
      const de = await deps.roteiroAnterior(produto.id, lido.dados.roteiroId!);
      if (!de) return json(404, { erro: "nao_encontrado" });
      // 29: a cópia lembra de onde veio (a lista do ciclo novo mostra só as originais)
      await deps.gravarRoteiro(q.creator.id, produto.id, "similar", { ...copiarRoteiro(de, produto.nome), copia_de: lido.dados.roteiroId });
      deps.log.info({ evento: "roteiro_montado", de: "anterior" });
      return json(200, { ok: true });
    }
    if (await deps.roteiroAtual(produto.id)) return json(200, { ok: true });
    if (lido.dados.de === "parecido") {
      const de = produto.parecidoId ? await deps.roteiroAtual(produto.parecidoId) : null;
      if (!de) return json(409, { erro: "sem_parecido" });
      // 28: formato e cores são do outro produto (pode nem ser roupa): o parecido começa Livre
      const sem: Record<string, unknown> = copiarRoteiro(de, produto.nome);
      for (const k of ["formato_roteiro", "cores_modo", "cores_roteiro"]) delete sem[k];
      await deps.gravarRoteiro(q.creator.id, produto.id, "similar", sem as RoteiroProduto);
    } else {
      const r = roteiroDoBanco(produto, await deps.curadoria(q.creator.id, produto.nicho));
      if (!normalizarRoteiro(r, produto)) return json(409, { erro: "sem_curadoria" });
      await deps.gravarRoteiro(q.creator.id, produto.id, "banco", r);
    }
    deps.log.info({ evento: "roteiro_montado", de: lido.dados.de });
    return json(200, { ok: true });
  } catch (e) {
    deps.log.error({ evento: "roteiro_erro", erro: e instanceof Error ? e.message : String(e) });
    return json(500, { erro: "interno" });
  }
}

const nomeProduto = z.string().transform((s) => s.trim().replace(/\s+/g, " ")).pipe(z.string().min(3).max(120));
const novo = z.object({
  nome: nomeProduto,
  nicho: z.enum(NICHOS),
  parecidoId: z.uuid().nullable().optional(),
  /** 09: o que ela escreve sobre o produto (vai para a IA). */
  descricao: z.string().max(1000).nullable().optional(),
  /** 16: situação da amostra (o prazo de 14 dias conta a partir de recebidoEm). */
  amostra: z.object({ controle: z.enum(["prazo", "aguardando", "antigo"]), recebidoEm: z.iso.date().optional() }),
  /** 28: cores da peça (só roupa) e o formato da primeira curadoria do Staffy */
  cores: z.array(z.unknown()).max(30).optional(),
  formato: z.object({ formato: z.string().max(30), coresModo: z.string().max(10) }).optional(),
});

/** POST /api/produtos/novo: produto que não está na lista (marcado como "tenho"). */
export async function tratarProdutoNovo(req: Request, deps: DepsMontagem): Promise<Response> {
  const lido = await lerPedidoJson(req, novo);
  if (!lido.ok) return lido.resposta;
  try {
    const q = await quem(deps);
    if (q.erro) return q.erro;
    const { controle, recebidoEm } = lido.dados.amostra;
    if (controle === "prazo" && (!recebidoEm || recebidoEm > hojeLocal())) return json(400, { erro: "data_invalida" });
    const slug = slugUnico(lido.dados.nome, await deps.slugs(q.creator.id));
    const amostra = { controle, recebidoEm: controle === "prazo" ? recebidoEm! : null };
    const cores = temTamanhos(lido.dados.nicho) ? limparCores(lido.dados.cores) : [];
    let formatoInicial: EscolhaFormato | undefined;
    if (lido.dados.formato) {
      const v = validarFormato(lido.dados.formato.formato, lido.dados.nicho, cores, lido.dados.formato.coresModo);
      if (!v) return json(400, { erro: "formato_invalido" });
      formatoInicial = v;
    }
    const id = await deps.criarProduto(q.creator.id, {
      slug, nome: lido.dados.nome, nicho: lido.dados.nicho, parecidoId: lido.dados.parecidoId ?? null, descricao: lido.dados.descricao?.trim() || null, amostra,
      ...(cores.length ? { cores } : {}),
      ...(formatoInicial ? { formatoInicial } : {}),
    });
    deps.log.info({ evento: "produto_criado" });
    return json(200, { id });
  } catch (e) {
    deps.log.error({ evento: "produto_erro", erro: e instanceof Error ? e.message : String(e) });
    return json(500, { erro: "interno" });
  }
}

const editar = z.object({ produtoId: z.uuid(), nome: nomeProduto, nicho: z.enum(NICHOS), cores: z.array(z.unknown()).max(30).optional() });

/** POST /api/produtos/editar: nome e nicho do produto (página do produto, 09). */
export async function tratarEditarProduto(req: Request, deps: DepsMontagem): Promise<Response> {
  const lido = await lerPedidoJson(req, editar);
  if (!lido.ok) return lido.resposta;
  try {
    const q = await quem(deps);
    if (q.erro) return q.erro;
    if (!(await deps.produto(lido.dados.produtoId))) return json(404, { erro: "nao_encontrado" });
    const { nome, nicho, cores } = lido.dados;
    await deps.editarProduto(q.creator.id, lido.dados.produtoId, { nome, nicho, ...(cores ? { cores: temTamanhos(nicho) ? limparCores(cores) : [] } : {}) });
    deps.log.info({ evento: "produto_editado" });
    return json(200, { ok: true });
  } catch (e) {
    deps.log.error({ evento: "produto_erro", erro: e instanceof Error ? e.message : String(e) });
    return json(500, { erro: "interno" });
  }
}
