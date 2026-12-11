// 09: POST /api/produtos/curadoria — curadoria do produto com a IA em segundo plano (after) ou do banco do nicho.
// A IA nunca sobrescreve um roteiro que já existe; dois pedidos seguidos geram uma vez só.
import { limparCores, validarFormato } from "@/lib/curadoria/formatos";
import { temTamanhos } from "@/lib/preparacao/produtos";
import type { Logger } from "pino";
import { z } from "zod";
import type { Inscricao, Mensagem } from "@/lib/avisos/disparo";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import type { ImagemIa } from "@/lib/ia/claude";
import { gerarCuradoria, LIMITE_CRITICO_MS, LIMITE_REDATOR_MS } from "@/lib/curadoria/gerar";
import {
  normalizarRoteiro,
  roteiroDoBanco,
} from "@/lib/preparacao/roteiro";
import type { Curadoria, RoteiroProduto } from "@/lib/preparacao/tipos";
import { fotosDoProduto, nomeDoProduto } from "./lista";
import { estadoIa } from "./pagina";

/** 18: redator + crítico + fotos + o resto cabem nos 120 s da rota (maxDuration), com folga para marcar e avisar. */
export const LIMITE_CURADORIA_MS = LIMITE_REDATOR_MS + LIMITE_CRITICO_MS;
export const LIMITE_FOTO_MS = 8_000;
export interface CuradoriaIa {
  estado: "montando" | "pronta" | "falhou";
  desde: string;
}
interface Produto {
  id: string;
  nome: string;
  nicho: string;
  dados: Record<string, unknown> | null;
}

export interface DepsCuradoriaIa {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{
    id: string;
    papel: "dona" | "mentora" | "operador";
  } | null>;
  /** Lido com o RLS. */
  /** Lido com o RLS e só da creator em uso (quem é mentora de outra creator não escreve nela). */
  produto(creatorId: string, id: string): Promise<Produto | null>;
  temRoteiro(produtoId: string): Promise<boolean>;
  temIa(): boolean;
  /** Limite por pessoa (o mesmo do roteiro de hoje); false = passou. */
  registrar(creatorId: string): Promise<boolean>;
  /** Grava dados.curadoria_ia. Com exigirLivre, só se ninguém marcou "montando" (versão do produto); false = outro marcou. */
  marcar(
    produtoId: string,
    estado: CuradoriaIa,
    exigirLivre: boolean,
  ): Promise<boolean>;
  curadoria(creatorId: string, nicho: string): Promise<Curadoria>;
  /** 18: frases dos roteiros recentes dela em outros produtos (para não repetir). */
  historico(creatorId: string, excetoProdutoId: string): Promise<string[]>;
  /** 18: o jeito dela de editar as sugestões. */
  edicoesDaDona(creatorId: string): Promise<{ antes: string; depois: string }[]>;
  /** Uma foto do R2; a que falhar fica de fora sem tirar as outras. */
  lerFoto(chave: string): Promise<ImagemIa>;
  chamar(
    modelo: string,
    prompt: string,
    limiteMs: number,
    maxTokens: number,
    imagens: ImagemIa[],
  ): Promise<string>;
  /** Grava pelo servidor (depois da resposta não há mais o pedido dela); a permissão foi conferida antes. */
  gravarRoteiro(
    creatorId: string,
    produtoId: string,
    origem: "ia" | "banco",
    conteudo: RoteiroProduto,
  ): Promise<void>;
  /** Donas da creator e quem pediu, sem repetir. */
  /** Membros da creator (para destinatariosDe). */
  membros(creatorId: string): Promise<{ user_id: string; papel: string }[]>;
  inscricoes(userId: string): Promise<Inscricao[]>;
  enviar(i: Inscricao, m: Mensagem): Promise<number>;
  desativar(endpoint: string): Promise<void>;
  depois(tarefa: () => Promise<void>): void;
  agora(): Date;
  modelo: string;
  log: Pick<Logger, "info" | "warn" | "error">;
}

const esquema = z.strictObject({
  produtoId: z.uuid(),
  de: z.enum(["ia", "eu"]),
});

export function avisoDaCuradoria(
  produto: { id: string; nome: string },
  ok: boolean,
): Mensagem {
  const url = `/app/produtos/${produto.id}`;
  return ok
    ? {
        titulo: `Seu Staffy finalizou a curadoria da ${produto.nome}`,
        corpo: "Toque para ver as ideias e começar a gravar.",
        url,
      }
    : {
        titulo: `Seu Staffy precisa da sua ajuda com a ${produto.nome}`,
        corpo: "Ele não conseguiu criar a curadoria sozinho. Toque para ele tentar de novo ou para ajudar agora.",
        url,
      };
}

/** Quem recebe o aviso: donas e operadores da creator (como a edição pronta) e quem pediu, sem repetir. */
export function destinatariosDe(membros: { user_id: string; papel: string }[], pedidoPor: string): string[] {
  return [...new Set([...membros.filter((m) => m.papel === "dona" || m.papel === "operador").map((m) => m.user_id), pedidoPor])];
}

async function avisar(
  deps: DepsCuradoriaIa,
  creatorId: string,
  userId: string,
  m: Mensagem,
) {
  for (const u of destinatariosDe(await deps.membros(creatorId), userId)) {
    for (const i of await deps.inscricoes(u)) {
      try {
        const r = await deps.enviar(i, m);
        if (r === 404 || r === 410) await deps.desativar(i.endpoint);
      } catch {
        deps.log.warn({ evento: "curadoria_aviso_falhou" });
      }
    }
  }
}

/** A geração em si (roda depois da resposta). */
export async function gerarCuradoriaIa(
  deps: DepsCuradoriaIa,
  p: Produto,
  creatorId: string,
  userId: string,
): Promise<void> {
  const t0 = Date.now();
  const nome = nomeDoProduto(p);
  const marca = (estado: CuradoriaIa["estado"]) =>
    deps.marcar(p.id, { estado, desde: deps.agora().toISOString() }, false);
  try {
    if (await deps.temRoteiro(p.id)) return void (await marca("pronta"));
    const fotos = fotosDoProduto(p.dados);
    const lidas = await Promise.allSettled(fotos.map((f) => deps.lerFoto(f.chave)));
    const imagens = lidas.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const [cur, historico, edicoes] = await Promise.all([
      deps.curadoria(creatorId, p.nicho),
      deps.historico(creatorId, p.id),
      deps.edicoesDaDona(creatorId),
    ]);
    const descricao =
      typeof p.dados?.descricao === "string" ? p.dados.descricao : undefined;
    // 28: formato escolhido na criação do produto; se deixou de servir (cores apagadas), vale Livre
    const cores = temTamanhos(p.nicho) ? limparCores(p.dados?.cores) : [];
    const fi = (p.dados?.formato_inicial ?? {}) as { formato?: unknown; coresModo?: unknown };
    const modo = typeof fi.coresModo === "string" ? fi.coresModo : "parte";
    const escolha =
      validarFormato(typeof fi.formato === "string" ? fi.formato : "livre", p.nicho, cores, modo) ??
      validarFormato("livre", p.nicho, cores, modo) ??
      validarFormato("livre", p.nicho, cores, "parte")!;
    const { conteudo, critico } = await gerarCuradoria(
      {
        produto: { id: p.id, nome: p.nome, nicho: p.nicho },
        descricao,
        imagens,
        curadoria: cur,
        historico,
        edicoes,
        comCritico: true,
        ganchos: 28,
        limiteRedatorMs: LIMITE_REDATOR_MS,
        formato: { ...escolha, cores },
      },
      { chamar: deps.chamar, modelo: deps.modelo, log: deps.log },
    );
    if (await deps.temRoteiro(p.id)) return void (await marca("pronta"));
    await deps.gravarRoteiro(creatorId, p.id, "ia", conteudo);
    await marca("pronta");
    deps.log.info({
      evento: "curadoria_ia",
      ms: Date.now() - t0,
      fotos: imagens.length,
      critico,
    });
    await avisar(
      deps,
      creatorId,
      userId,
      avisoDaCuradoria({ id: p.id, nome }, true),
    );
  } catch (e) {
    deps.log.warn({
      evento: "curadoria_ia_falhou",
      mensagem: e instanceof Error ? e.message.slice(0, 300) : String(e),
      ms: Date.now() - t0,
    });
    await marca("falhou").catch(() => false);
    await avisar(
      deps,
      creatorId,
      userId,
      avisoDaCuradoria({ id: p.id, nome }, false),
    ).catch(() => undefined);
  }
}

export async function tratarCuradoria(
  req: Request,
  deps: DepsCuradoriaIa,
): Promise<Response> {
  const lido = await lerPedidoJson(req, esquema);
  if (!lido.ok) return lido.resposta;
  try {
    const usuario = await deps.usuario();
    if (!usuario) return json(401, { erro: "sem_login" });
    const creator = await deps.creatorAtual();
    if (!creator) return json(404, { erro: "nao_encontrado" });
    if (creator.papel === "mentora")
      return json(403, { erro: "sem_permissao" });
    const produto = await deps.produto(creator.id, lido.dados.produtoId);
    if (!produto) return json(404, { erro: "nao_encontrado" });
    if (await deps.temRoteiro(produto.id))
      return json(200, { estado: "ja_tem" });

    if (lido.dados.de === "eu") {
      const r = roteiroDoBanco(
        produto,
        await deps.curadoria(creator.id, produto.nicho),
      );
      if (!normalizarRoteiro(r, produto))
        return json(409, { erro: "sem_curadoria" });
      await deps.gravarRoteiro(creator.id, produto.id, "banco", r);
      deps.log.info({ evento: "curadoria_banco" });
      return json(200, { estado: "ok" });
    }

    if (!deps.temIa()) return json(503, { erro: "sem_ia" });
    if (estadoIa(produto.dados, deps.agora()) === "montando")
      return json(202, { estado: "montando" });
    if (!(await deps.registrar(creator.id)))
      return json(429, { erro: "limite" });
    if (
      !(await deps.marcar(
        produto.id,
        { estado: "montando", desde: deps.agora().toISOString() },
        true,
      ))
    )
      return json(202, { estado: "montando" });
    deps.depois(() => gerarCuradoriaIa(deps, produto, creator.id, usuario.id));
    return json(202, { estado: "ok" });
  } catch (e) {
    deps.log.error({
      evento: "curadoria_erro",
      erro: e instanceof Error ? e.message : String(e),
    });
    return json(500, { erro: "interno" });
  }
}
