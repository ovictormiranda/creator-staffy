import type { Logger } from "pino";
import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import { copiarRoteiro, normalizarRoteiro, roteiroDoBanco } from "./roteiro";
import type { Curadoria, RoteiroProduto } from "./tipos";

export const NICHOS = ["Moda", "Beleza", "Fitness"] as const;

export interface DepsMontagem {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{ id: string; papel: "dona" | "mentora" | "operador" } | null>;
  /** Produto lido com o RLS. */
  produto(id: string): Promise<{ id: string; nome: string; nicho: string; parecidoId: string | null } | null>;
  roteiroAtual(produtoId: string): Promise<RoteiroProduto | null>;
  curadoria(creatorId: string, nicho: string): Promise<Curadoria>;
  gravarRoteiro(creatorId: string, produtoId: string, origem: "banco" | "similar" | "ia", conteudo: RoteiroProduto): Promise<void>;
  slugs(creatorId: string): Promise<Set<string>>;
  criarProduto(creatorId: string, p: { slug: string; nome: string; nicho: string; parecidoId: string | null }): Promise<string>;
  log: Pick<Logger, "info" | "warn" | "error">;
}

async function quem(deps: Pick<DepsMontagem, "usuario" | "creatorAtual">) {
  if (!(await deps.usuario())) return { erro: json(401, { erro: "sem_login" }) };
  const creator = await deps.creatorAtual();
  if (!creator) return { erro: json(404, { erro: "nao_encontrado" }) };
  if (creator.papel === "mentora") return { erro: json(403, { erro: "sem_permissao" }) };
  return { creator };
}

const montar = z.object({ produtoId: z.uuid(), de: z.enum(["banco", "parecido"]) });

/** POST /api/roteiro/montar: dá um roteiro ao produto que não tem (do produto parecido ou do banco do nicho). */
export async function tratarMontar(req: Request, deps: DepsMontagem): Promise<Response> {
  const lido = await lerPedidoJson(req, montar);
  if (!lido.ok) return lido.resposta;
  try {
    const q = await quem(deps);
    if (q.erro) return q.erro;
    const produto = await deps.produto(lido.dados.produtoId);
    if (!produto) return json(404, { erro: "nao_encontrado" });
    if (await deps.roteiroAtual(produto.id)) return json(200, { ok: true });
    if (lido.dados.de === "parecido") {
      const de = produto.parecidoId ? await deps.roteiroAtual(produto.parecidoId) : null;
      if (!de) return json(409, { erro: "sem_parecido" });
      await deps.gravarRoteiro(q.creator.id, produto.id, "similar", copiarRoteiro(de, produto.nome));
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

const novo = z.object({
  nome: z.string().transform((s) => s.trim().replace(/\s+/g, " ")).pipe(z.string().min(3).max(120)),
  nicho: z.enum(NICHOS),
  parecidoId: z.uuid().nullable().optional(),
});

/** POST /api/produtos/novo: produto que não está na lista (marcado como "tenho"). */
export async function tratarProdutoNovo(req: Request, deps: DepsMontagem): Promise<Response> {
  const lido = await lerPedidoJson(req, novo);
  if (!lido.ok) return lido.resposta;
  try {
    const q = await quem(deps);
    if (q.erro) return q.erro;
    const slug = slugUnico(lido.dados.nome, await deps.slugs(q.creator.id));
    const id = await deps.criarProduto(q.creator.id, { slug, nome: lido.dados.nome, nicho: lido.dados.nicho, parecidoId: lido.dados.parecidoId ?? null });
    deps.log.info({ evento: "produto_criado" });
    return json(200, { id });
  } catch (e) {
    deps.log.error({ evento: "produto_erro", erro: e instanceof Error ? e.message : String(e) });
    return json(500, { erro: "interno" });
  }
}

const semAcento = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const PARAR = new Set(["com", "sem", "para", "pra", "dos", "das", "que", "kit", "feminina", "feminino"]);
const palavras = (t: string) => new Set(semAcento(t).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !PARAR.has(w)));

/** Candidatos ordenados pelo nome mais parecido (candidatosSimilares do protótipo). */
export function parecidos<T extends { nome: string }>(nome: string, candidatos: T[]): (T & { parecido: boolean })[] {
  const ws = palavras(nome);
  return candidatos
    .map((c) => {
      let sc = 0;
      for (const w of palavras(c.nome)) if (ws.has(w)) sc++;
      return { c, sc };
    })
    .sort((a, b) => b.sc - a.sc || a.c.nome.localeCompare(b.c.nome))
    .map(({ c, sc }) => ({ ...c, parecido: sc > 0 }));
}

export function slugUnico(nome: string, existentes: Set<string>): string {
  const base = semAcento(nome).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "produto";
  if (!existentes.has(base)) return base;
  let n = 2;
  while (existentes.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}
