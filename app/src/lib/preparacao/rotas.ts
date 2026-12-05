import { NIVEIS_VALIDOS, type Nivel } from "@/lib/edicao/niveis";
import type { Logger } from "pino";
import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import type { MarcaTake } from "@/lib/gravacao/tentativas";
import {
  novaSessao,
  novaSessaoUnica,
  separar,
  type SessaoNova,
} from "./sessao";
import type { Curadoria, RoteiroProduto, Sessao } from "./tipos";

/** Corpo máximo de um salvamento (a sessão inteira com os históricos dos itens). */
export const LIMITE_CORPO = 256 * 1024;

export interface LinhaConflito {
  id: string;
  status: string;
  config: unknown;
  roteiro: unknown;
  tempos: unknown;
  updated_at: string;
}
export interface Preparar {
  compromissoId: string | null;
  inicioOriginal: string | null;
  produtoId: string;
  tipo: "normal" | "unico";
  config: Record<string, unknown>;
  roteiro: Record<string, unknown>;
  tempos: Record<string, unknown>;
}
export interface Salvar {
  id: string;
  base: string;
  status: "preparando" | "pronto" | "gravando" | "bruto";
  config: Record<string, unknown>;
  roteiro: Record<string, unknown>;
  tempos: Record<string, unknown>;
  eventos: {
    tipo: string;
    alvo_tipo: string;
    alvo_id: string;
    antes?: unknown;
    depois?: unknown;
  }[];
}
export interface DepsSessao {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{
    id: string;
    papel: "dona" | "mentora" | "operador";
  } | null>;
  /** Produto da gravação, lido com o RLS (null se ela não aparece para quem pediu). */
  produtoDoCompromisso(id: string): Promise<string | null>;
  roteiroAtual(produtoId: string): Promise<RoteiroProduto | null>;
  curadoria(creatorId: string, nicho: string): Promise<Curadoria>;
  preparar(p: Preparar): Promise<string>;
  salvar(
    p: Salvar,
  ): Promise<
    { ok: true; updatedAt: string } | { ok: false; sessao: LinhaConflito }
  >;
  /** mandar_para_edicao; null quando o banco recusa (sem bruto pronto, etapa errada). */
  mandar(sessaoId: string, nivel: Nivel): Promise<string | null>;
  editado(jobId: string): Promise<void>;
  /** Nome do produto, lido com o RLS (null se não aparece). */
  nomeDoProduto(id: string): Promise<string | null>;
  criarAvulso(
    creatorId: string,
    a: { produtoId: string | null; produtoNome: string; pedido: PedidoAvulso },
  ): Promise<string>;
  ler(id: string): Promise<LinhaConflito | null>;
  brutos(sessaoId: string): Promise<BrutoDaSessao[]>;
  /** 07c2: marca (ou desmarca) a tentativa boa e desmarca as outras do mesmo take; false se o bruto não existe. */
  marcarBoa(brutoId: string, boa: boolean): Promise<boolean>;
  /** 07c2: manda um bruto enviado para a lixeira; false se não achou. */
  paraLixeira(brutoId: string): Promise<boolean>;
  /** 07h: "editar de novo" — nova edição da sessão com o motivo; erro = recusa do banco. */
  reeditar(
    sessaoId: string,
    motivo: string,
    nivel: Nivel | null,
  ): Promise<{ jobId: string } | { erro: ErroReeditar }>;
  log: Pick<Logger, "info" | "warn" | "error">;
}
export interface BrutoDaSessao {
  id: string;
  nome: string;
  tamanho: number;
  status: "enviando" | "enviado" | "falhou";
  ordem: number;
  take?: MarcaTake;
  /** 08c: duração do bruto em segundos (para o tempo estimado da edição), quando o banco sabe */
  duracaoS?: number | null;
}
export interface PedidoAvulso {
  o_que: { cortes: boolean; audio: boolean; textos: boolean; curto: boolean };
  obs: string;
}
export type AcaoSessao =
  | "criar"
  | "salvar"
  | "mandar"
  | "editado"
  | "avulso"
  | "ler"
  | "brutos"
  | "boa"
  | "lixeira"
  | "reeditar";
export const ACOES_SESSAO: readonly AcaoSessao[] = [
  "criar",
  "salvar",
  "mandar",
  "editado",
  "avulso",
  "ler",
  "brutos",
  "boa",
  "lixeira",
  "reeditar",
];
export type ErroReeditar = "edicao_andando" | "sem_edicao" | "bruto_apagado";
export const ERROS_REEDITAR: readonly ErroReeditar[] = [
  "edicao_andando",
  "sem_edicao",
  "bruto_apagado",
];

const id = z.uuid();
const objeto = z.record(z.string(), z.unknown());
const esquemas = {
  criar: z.object({
    compromissoId: id.optional(),
    inicioOriginal: z.iso.datetime({ offset: true }).optional(),
    produtoId: id,
    tipo: z.enum(["normal", "unico"]).default("normal"),
    formato: z.string().max(40).optional(),
  }),
  salvar: z.object({
    id,
    base: z.string().min(10).max(40),
    status: z.enum(["preparando", "pronto", "gravando", "bruto"]),
    config: objeto,
    roteiro: objeto,
    tempos: objeto,
    eventos: z
      .array(
        z.object({
          tipo: z.enum(["editar", "trocar", "ia", "plano", "formato_gancho"]),
          alvo_tipo: z.string().max(60),
          alvo_id: z.string().max(120),
          antes: z.unknown().optional(),
          depois: z.unknown().optional(),
        }),
      )
      .max(500),
  }),
  mandar: z.object({ id, nivel: z.enum(NIVEIS_VALIDOS).default("pro") }),
  editado: z.object({ jobId: id }),
  avulso: z
    .object({
      produtoId: id.optional(),
      nome: z
        .string()
        .transform((t) => t.trim().replace(/\s+/g, " "))
        .pipe(z.string().min(3).max(120))
        .optional(),
      pedido: z.object({
        o_que: z.object({
          cortes: z.boolean(),
          audio: z.boolean(),
          textos: z.boolean(),
          curto: z.boolean(),
        }),
        obs: z.string().trim().max(500),
      }),
    })
    .refine((a) => !!a.produtoId || !!a.nome),
  ler: z.object({ id }),
  brutos: z.object({ id }),
  boa: z.object({ brutoId: id, boa: z.boolean() }),
  lixeira: z.object({ brutoId: id }),
  reeditar: z.object({
    id,
    motivo: z.string().trim().min(3).max(500),
    nivel: z.enum(NIVEIS_VALIDOS).optional(),
  }),
};

/**
 * POST /api/sessao/<acao>: criar (preparar uma gravação: devolve a sessão já ligada ou cria uma nova) e salvar
 * (sessão inteira + eventos, só na versão que a tela tem). O banco (RLS e as funções) decide o acesso; aqui só
 * barra a mentora, valida e monta a sessão nova a partir do roteiro do produto.
 */
export async function tratarSessao(
  acao: AcaoSessao,
  req: Request,
  deps: DepsSessao,
): Promise<Response> {
  if (Number(req.headers.get("content-length") ?? 0) > LIMITE_CORPO)
    return json(413, { erro: "grande_demais" });
  const lido = await lerPedidoJson(
    req,
    esquemas[acao] as z.ZodType<Record<string, unknown>>,
  );
  if (!lido.ok) return lido.resposta;
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const creator = await deps.creatorAtual();
    if (!creator) return json(404, { erro: "nao_encontrado" });
    if (acao === "ler") {
      const linha = await deps.ler((lido.dados as { id: string }).id);
      return linha
        ? json(200, { sessao: linha })
        : json(404, { erro: "nao_encontrado" });
    }
    if (acao === "brutos")
      return json(200, {
        brutos: await deps.brutos((lido.dados as { id: string }).id),
      });
    if (creator.papel === "mentora")
      return json(403, { erro: "sem_permissao" });

    if (acao === "boa") {
      const b = lido.dados as { brutoId: string; boa: boolean };
      return (await deps.marcarBoa(b.brutoId, b.boa))
        ? json(200, { ok: true })
        : json(404, { erro: "nao_encontrado" });
    }
    if (acao === "lixeira") {
      // bruto só sai com a dona (07d); o banco também barra
      if (creator.papel !== "dona") return json(403, { erro: "so_a_dona" });
      return (await deps.paraLixeira(
        (lido.dados as { brutoId: string }).brutoId,
      ))
        ? json(200, { ok: true })
        : json(404, { erro: "nao_encontrado" });
    }
    if (acao === "mandar") {
      const m = lido.dados as { id: string; nivel: Nivel };
      const jobId = await deps.mandar(m.id, m.nivel);
      if (!jobId) return json(409, { erro: "sem_bruto" });
      deps.log.info({ evento: "sessao_mandada" });
      return json(200, { jobId });
    }
    if (acao === "reeditar") {
      const d = lido.dados as { id: string; motivo: string; nivel?: Nivel };
      const r = await deps.reeditar(d.id, d.motivo, d.nivel ?? null);
      if ("erro" in r) return json(409, { erro: r.erro });
      deps.log.info({ evento: "sessao_reeditada" });
      return json(200, { jobId: r.jobId });
    }
    if (acao === "editado") {
      await deps.editado((lido.dados as { jobId: string }).jobId);
      return json(200, { ok: true });
    }
    if (acao === "avulso") {
      const a = lido.dados as {
        produtoId?: string;
        nome?: string;
        pedido: PedidoAvulso;
      };
      let produtoNome = a.nome ?? "";
      if (a.produtoId) {
        const nome = await deps.nomeDoProduto(a.produtoId);
        if (!nome) return json(404, { erro: "nao_encontrado" });
        produtoNome = `${nome} · avulso`;
      }
      const sessaoId = await deps.criarAvulso(creator.id, {
        produtoId: a.produtoId ?? null,
        produtoNome,
        pedido: a.pedido,
      });
      deps.log.info({ evento: "avulso_criado" });
      return json(200, { id: sessaoId });
    }

    if (acao === "criar") {
      const p = lido.dados as z.infer<typeof esquemas.criar>;
      let produtoId = p.produtoId;
      if (p.compromissoId) {
        const doCompromisso = await deps.produtoDoCompromisso(p.compromissoId);
        if (!doCompromisso) return json(404, { erro: "nao_encontrado" });
        produtoId = doCompromisso;
      }
      const roteiro = await deps.roteiroAtual(produtoId);
      if (!roteiro) return json(409, { erro: "sem_roteiro" });
      let nova: SessaoNova;
      if (p.tipo === "unico") {
        try {
          nova = novaSessaoUnica(
            roteiro,
            await deps.curadoria(creator.id, roteiro.nicho),
            p.formato ?? "",
            Date.now(),
          );
        } catch {
          return json(400, { erro: "formato" });
        }
      } else nova = novaSessao(roteiro, Date.now());
      const partes = separar({ ...nova, id: "" } as Sessao);
      const sessaoId = await deps.preparar({
        compromissoId: p.compromissoId ?? null,
        inicioOriginal: p.inicioOriginal
          ? new Date(p.inicioOriginal).toISOString()
          : null,
        produtoId,
        tipo: p.tipo,
        config: partes.config,
        roteiro: partes.roteiro,
        tempos: partes.tempos,
      });
      deps.log.info({ evento: "sessao_preparada", tipo: p.tipo });
      return json(200, { id: sessaoId });
    }

    const r = await deps.salvar(lido.dados as unknown as Salvar);
    if (!r.ok) return json(409, { sessao: r.sessao });
    return json(200, { updated_at: r.updatedAt });
  } catch (e) {
    deps.log.error({
      evento: "sessao_erro",
      acao,
      erro: e instanceof Error ? e.message : String(e),
    });
    return json(500, { erro: "interno" });
  }
}
