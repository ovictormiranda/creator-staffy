import type { Logger } from "pino";
import { z } from "zod";
import { esquemaMarcaTake } from "@/lib/gravacao/tentativas";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import type { R2 } from "@/lib/r2/cliente";
import { chaveBruto, extensaoDeVideo } from "@/lib/r2/chaves";

export const TAMANHO_PARTE = 64 * 1024 * 1024;
export const TAMANHO_MAXIMO = 5 * 1024 ** 3;
const TIPOS_ACEITOS = new Set(["video/quicktime", "video/mp4", ""]);
const MAX_LINKS_POR_PEDIDO = 16;

export type AcaoUpload =
  "iniciar" | "assinar" | "estado" | "concluir" | "cancelar";
export const ACOES_UPLOAD: readonly AcaoUpload[] = [
  "iniciar",
  "assinar",
  "estado",
  "concluir",
  "cancelar",
];

export interface BrutoLido {
  id: string;
  creatorId: string;
  sessaoId: string;
  chave: string;
  uploadId: string;
  tamanho: number;
  status: string;
}

export interface DepsUpload {
  usuario(): Promise<{ id: string } | null>;
  /** Sessão em que quem está logado pode escrever (dona ou operador), com a etapa e se há pedido de edição na fila; ou null. */
  sessaoComEscrita(
    sessaoId: string,
  ): Promise<{
    creatorId: string;
    status?: string;
    pedidoNaFila?: boolean;
  } | null>;
  brutos: {
    criar(b: {
      id: string;
      creatorId: string;
      sessaoId: string;
      nome: string;
      tamanho: number;
      chave: string;
      uploadId: string;
      ordem: number;
      meta: Record<string, unknown>;
    }): Promise<void>;
    ler(id: string): Promise<BrutoLido | null>;
    marcar(id: string, status: "enviado" | "falhou"): Promise<void>;
  };
  r2: R2;
  novoId(): string;
  log: Pick<Logger, "info" | "warn" | "error">;
}

const id = z.uuid();
const esquemas = {
  iniciar: z.object({
    sessaoId: id,
    nome: z.string().min(1).max(255),
    tamanho: z.number().int(),
    tipo: z.string().max(100),
    ordem: z.number().int().min(1).max(999),
    // 07c2: take gravado pelo app (cenário, parte, tentativa…); o servidor guarda em meta.take
    take: esquemaMarcaTake.optional(),
  }),
  assinar: z.object({
    brutoId: id,
    partes: z.array(z.number().int()).min(1).max(MAX_LINKS_POR_PEDIDO),
  }),
  estado: z.object({ brutoId: id }),
  concluir: z.object({
    brutoId: id,
    partes: z
      .array(
        z.object({ n: z.number().int(), etag: z.string().min(1).max(200) }),
      )
      .min(1)
      .max(10000),
  }),
  cancelar: z.object({ brutoId: id }),
};

const totalDePartes = (tamanho: number) => Math.ceil(tamanho / TAMANHO_PARTE);
const naoEncontrado = () => json(404, { erro: "nao_encontrado" });

/**
 * POST /api/upload/<acao>: o servidor confere sessão e papel, cria o envio em partes no R2 e assina um link
 * por parte; o aparelho manda as partes direto ao R2. Chave, tamanho e status do bruto só o servidor grava.
 * O log nunca recebe nome de arquivo nem chave.
 */
export async function tratarUpload(
  acao: AcaoUpload,
  req: Request,
  deps: DepsUpload,
): Promise<Response> {
  const lido = await lerPedidoJson(
    req,
    esquemas[acao] as z.ZodType<Record<string, unknown>>,
  );
  if (!lido.ok) return lido.resposta;
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    if (acao === "iniciar")
      return await iniciar(
        lido.dados as z.infer<typeof esquemas.iniciar>,
        deps,
      );

    const bruto = await deps.brutos.ler(lido.dados.brutoId as string);
    if (!bruto || !(await deps.sessaoComEscrita(bruto.sessaoId)))
      return naoEncontrado();
    if (acao === "assinar")
      return await assinar(
        bruto,
        lido.dados as z.infer<typeof esquemas.assinar>,
        deps,
      );
    if (acao === "estado") {
      if (bruto.status !== "enviando")
        return json(200, {
          status: bruto.status,
          tamanhoParte: TAMANHO_PARTE,
          partes: [],
        });
      const partes = await deps.r2.listarPartes(bruto.chave, bruto.uploadId);
      if (partes)
        return json(200, {
          status: bruto.status,
          tamanhoParte: TAMANHO_PARTE,
          partes,
        });
      return json(200, {
        status: await resolverEnvioSumido(bruto, deps),
        tamanhoParte: TAMANHO_PARTE,
        partes: [],
      });
    }
    if (acao === "concluir")
      return await concluir(
        bruto,
        lido.dados as z.infer<typeof esquemas.concluir>,
        deps,
      );
    if (bruto.status === "enviando") {
      await deps.r2.cancelar(bruto.chave, bruto.uploadId);
      await deps.brutos.marcar(bruto.id, "falhou");
      deps.log.info({ evento: "upload_cancelado", brutoId: bruto.id });
    }
    return json(200, {
      status: bruto.status === "enviando" ? "falhou" : bruto.status,
    });
  } catch (e) {
    deps.log.error({
      evento: "upload_falha",
      acao,
      tipo: e instanceof Error ? e.name : typeof e,
    });
    return json(500, { erro: "interno" });
  }
}

async function iniciar(
  d: z.infer<typeof esquemas.iniciar>,
  deps: DepsUpload,
): Promise<Response> {
  const ext = extensaoDeVideo(d.nome);
  if (
    !ext ||
    !TIPOS_ACEITOS.has(d.tipo.toLowerCase()) ||
    d.tamanho < 1 ||
    d.tamanho > TAMANHO_MAXIMO
  ) {
    return json(400, { erro: "arquivo" });
  }
  const sessao = await deps.sessaoComEscrita(d.sessaoId);
  if (!sessao) return naoEncontrado();
  // 07c1: arquivo novo com a sessão esperando o bruto, ou já mandada com o pedido ainda na fila;
  // 07c2: também durante a gravação (cada take do app é registrado ao parar)
  if (!(
    sessao.status === "gravando" ||
    sessao.status === "bruto" ||
    (sessao.status === "gravado" && sessao.pedidoNaFila)
  ))
    return json(409, { erro: "etapa" });
  const brutoId = deps.novoId();
  const chave = chaveBruto(sessao.creatorId, d.sessaoId, brutoId, d.nome);
  const tipo =
    d.tipo.toLowerCase() || (ext === "mov" ? "video/quicktime" : "video/mp4");
  const uploadId = await deps.r2.criarEnvio(chave, tipo);
  await deps.brutos.criar({
    id: brutoId,
    creatorId: sessao.creatorId,
    sessaoId: d.sessaoId,
    nome: d.nome,
    tamanho: d.tamanho,
    chave,
    uploadId,
    ordem: d.ordem,
    meta: d.take ? { take: d.take } : {},
  });
  const partes = totalDePartes(d.tamanho);
  deps.log.info({ evento: "upload_iniciado", brutoId, partes });
  return json(200, { brutoId, tamanhoParte: TAMANHO_PARTE, partes });
}

async function assinar(
  bruto: BrutoLido,
  d: z.infer<typeof esquemas.assinar>,
  deps: DepsUpload,
): Promise<Response> {
  if (bruto.status !== "enviando") return json(409, { erro: "estado" });
  const total = totalDePartes(bruto.tamanho);
  if (d.partes.some((n) => n < 1 || n > total))
    return json(400, { erro: "dados_invalidos" });
  const urls = await Promise.all(
    d.partes.map(async (n) => ({
      n,
      url: await deps.r2.assinarParte(bruto.chave, bruto.uploadId, n),
    })),
  );
  return json(200, { urls });
}

async function concluir(
  bruto: BrutoLido,
  d: z.infer<typeof esquemas.concluir>,
  deps: DepsUpload,
): Promise<Response> {
  if (bruto.status === "enviado") return json(200, { status: "enviado" });
  if (bruto.status !== "enviando") return json(409, { erro: "estado" });
  const total = totalDePartes(bruto.tamanho);
  const numeros = new Set(d.partes.map((p) => p.n));
  if (
    d.partes.length !== total ||
    numeros.size !== total ||
    [...numeros].some((n) => n < 1 || n > total)
  ) {
    return json(400, { erro: "dados_invalidos" });
  }
  try {
    await deps.r2.concluir(bruto.chave, bruto.uploadId, d.partes);
  } catch (e) {
    if (!(
      e instanceof Error &&
      e.name === "ErroR2" &&
      (e as Error & { status?: number }).status === 404
    ))
      throw e;
    // O envio não existe mais no R2: talvez já tenha sido concluído (e a resposta se perdeu), talvez cancelado.
    const status = await resolverEnvioSumido(bruto, deps);
    return status === "enviado"
      ? json(200, { status })
      : json(409, { erro: "envio_perdido" });
  }
  const tamanho = await deps.r2.tamanho(bruto.chave);
  if (tamanho !== bruto.tamanho) {
    await deps.brutos.marcar(bruto.id, "falhou");
    await deps.r2.apagar(bruto.chave);
    deps.log.warn({ evento: "upload_tamanho_diferente", brutoId: bruto.id });
    return json(409, { erro: "tamanho" });
  }
  await deps.brutos.marcar(bruto.id, "enviado");
  deps.log.info({ evento: "upload_concluido", brutoId: bruto.id });
  return json(200, { status: "enviado" });
}

/**
 * O R2 não conhece mais o envio em partes. Se o objeto está lá com o tamanho declarado, o envio foi concluído
 * (marca enviado); senão, o envio se perdeu (marca falhou, apaga o que houver) e o aparelho recomeça do zero.
 */
async function resolverEnvioSumido(
  bruto: BrutoLido,
  deps: DepsUpload,
): Promise<"enviado" | "falhou"> {
  const tamanho = await deps.r2.tamanho(bruto.chave);
  if (tamanho === bruto.tamanho) {
    await deps.brutos.marcar(bruto.id, "enviado");
    deps.log.info({ evento: "upload_recuperado", brutoId: bruto.id });
    return "enviado";
  }
  await deps.brutos.marcar(bruto.id, "falhou");
  if (tamanho !== null) await deps.r2.apagar(bruto.chave);
  deps.log.warn({ evento: "upload_perdido", brutoId: bruto.id });
  return "falhou";
}
