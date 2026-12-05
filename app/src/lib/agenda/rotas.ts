import type { Logger } from "pino";
import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import { cortarSerie, escreverRegra, lerRegra } from "./recorrencia";
import { partesLocais } from "./tempo";

export const TIPOS = [
  "gravacao",
  "live",
  "treino",
  "estudo",
  "trabalho",
  "casa",
  "outro",
] as const;
export type TipoCompromisso = (typeof TIPOS)[number];
export const AVISOS_MIN = [0, 5, 15, 30, 60, 1440] as const;
export const visibilidadePadrao = (t: TipoCompromisso) =>
  t === "gravacao" || t === "live" ? "equipe" : "so_eu";

export interface DadosCompromisso {
  tipo: TipoCompromisso;
  titulo: string;
  produtoId: string | null;
  diaInteiro: boolean;
  inicio: string;
  fim: string;
  rrule: string | null;
  visibilidade: "equipe" | "so_eu";
  avisoMin: number | null;
  observacao: string | null;
}
export interface SerieLida {
  id: string;
  creatorId: string;
  rrule: string | null;
  inicio: string;
}
export interface ExcecaoGravar {
  novoInicio?: string | null;
  novoFim?: string | null;
  status?: "aconteceu" | "adiado" | "cancelado" | null;
}
export interface RepoAgenda {
  criar(creatorId: string, d: DadosCompromisso): Promise<{ id: string }>;
  /** Lido com o RLS: invisível ou de outra creator volta null. */
  ler(id: string): Promise<SerieLida | null>;
  atualizar(id: string, d: Partial<DadosCompromisso>): Promise<boolean>;
  apagarLogico(id: string): Promise<boolean>;
  /** Move o início original de todas as ocorrências marcadas da série (quando o horário da série muda). */
  deslocarExcecoes(id: string, segundos: number): Promise<void>;
  gravarExcecao(
    id: string,
    creatorId: string,
    inicioOriginal: string,
    e: ExcecaoGravar,
  ): Promise<void>;
}
export interface DepsAgenda {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{
    id: string;
    papel: "dona" | "mentora" | "operador";
  } | null>;
  repo: RepoAgenda;
  log: Pick<Logger, "info" | "warn" | "error">;
}
export type AcaoAgenda = "criar" | "editar" | "apagar" | "marcar" | "adiar";
export const ACOES_AGENDA: readonly AcaoAgenda[] = [
  "criar",
  "editar",
  "apagar",
  "marcar",
  "adiar",
];

const instante = z.iso.datetime({ offset: true });
const id = z.uuid();
const dados = z.object({
  tipo: z.enum(TIPOS),
  titulo: z.string().trim().min(1).max(120),
  produtoId: id.nullable().default(null),
  diaInteiro: z.boolean().default(false),
  inicio: instante,
  fim: instante,
  rrule: z
    .string()
    .max(200)
    .nullable()
    .default(null)
    .refine((r) => {
      if (r === null) return true;
      try {
        lerRegra(r);
        return true;
      } catch {
        return false;
      }
    }),
  visibilidade: z.enum(["equipe", "so_eu"]).optional(),
  avisoMin: z
    .number()
    .int()
    .nullable()
    .default(null)
    .refine((m) => m === null || (AVISOS_MIN as readonly number[]).includes(m)),
  observacao: z.string().max(500).nullable().default(null),
});
const escopo = z.enum(["so_esta", "esta_e_proximas", "todas"]);
const esquemas = {
  criar: dados,
  editar: z.object({ id, escopo, inicioOriginal: instante.optional(), dados }),
  apagar: z.object({ id, escopo, inicioOriginal: instante.optional() }),
  marcar: z.object({
    id,
    inicioOriginal: instante,
    status: z.enum(["aconteceu", "cancelado"]).nullable(),
  }),
  adiar: z.object({
    id,
    inicioOriginal: instante,
    novoInicio: instante,
    novoFim: instante,
  }),
};

const ms = (s: string) => new Date(s).getTime();
const iso = (s: string) => new Date(s).toISOString();

function normalizar(
  d: z.infer<typeof dados>,
): DadosCompromisso | { erro: string } {
  if (d.tipo === "gravacao" && !d.produtoId) return { erro: "produto" };
  if (ms(d.fim) <= ms(d.inicio)) return { erro: "horario" };
  return {
    ...d,
    inicio: iso(d.inicio),
    fim: iso(d.fim),
    visibilidade: d.visibilidade ?? visibilidadePadrao(d.tipo),
  };
}

/**
 * POST /api/agenda/<acao>: criar, editar (só esta, esta e as próximas, todas), apagar, marcar (aconteceu/cancelado)
 * e adiar. Quem pode ver e mudar cada compromisso é decidido pelo banco (RLS); aqui só barra a mentora e valida.
 */
export async function tratarAgenda(
  acao: AcaoAgenda,
  req: Request,
  deps: DepsAgenda,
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
    const repo = deps.repo;

    if (acao === "criar") {
      const d = normalizar(lido.dados as z.infer<typeof dados>);
      if ("erro" in d) return json(400, d);
      const { id: novo } = await repo.criar(creator.id, d);
      deps.log.info({ evento: "compromisso_criado", tipo: d.tipo });
      return json(200, { id: novo });
    }

    const p = lido.dados as {
      id: string;
      escopo?: z.infer<typeof escopo>;
      inicioOriginal?: string;
    };
    const serie = await repo.ler(p.id);
    if (!serie || serie.creatorId !== creator.id)
      return json(404, { erro: "nao_encontrado" });
    const precisaOcorrencia = p.escopo && p.escopo !== "todas" && serie.rrule;
    if (precisaOcorrencia && !p.inicioOriginal)
      return json(400, { erro: "dados_invalidos" });
    const original = p.inicioOriginal ? iso(p.inicioOriginal) : undefined;

    if (acao === "editar") {
      const d = normalizar(
        (lido.dados as { dados: z.infer<typeof dados> }).dados,
      );
      if ("erro" in d) return json(400, d);
      if (p.escopo === "so_esta" && serie.rrule && original) {
        await repo.gravarExcecao(serie.id, creator.id, original, {
          novoInicio: d.inicio,
          novoFim: d.fim,
        });
      } else if (
        p.escopo === "esta_e_proximas" &&
        serie.rrule &&
        original &&
        ms(original) > ms(serie.inicio)
      ) {
        await repo.atualizar(serie.id, {
          rrule: cortarSerie(serie.rrule, partesLocais(new Date(original)).dia),
        });
        await repo.criar(creator.id, d);
      } else {
        // O formulário não mostra o fim da série: mantém o UNTIL/COUNT que já existia (ex.: depois de "este e os próximos").
        if (serie.rrule && d.rrule) {
          const antiga = lerRegra(serie.rrule);
          const nova = lerRegra(d.rrule);
          if (!nova.ate && !nova.vezes && (antiga.ate || antiga.vezes))
            d.rrule = escreverRegra({
              ...nova,
              ate: antiga.ate,
              vezes: antiga.vezes,
            });
        }
        const delta = Math.round((ms(d.inicio) - ms(serie.inicio)) / 1000);
        if (delta !== 0) await repo.deslocarExcecoes(serie.id, delta);
        await repo.atualizar(serie.id, d);
      }
      return json(200, { ok: true });
    }

    if (acao === "apagar") {
      if (p.escopo === "so_esta" && serie.rrule && original) {
        await repo.gravarExcecao(serie.id, creator.id, original, {
          status: "cancelado",
        });
      } else if (
        p.escopo === "esta_e_proximas" &&
        serie.rrule &&
        original &&
        ms(original) > ms(serie.inicio)
      ) {
        await repo.atualizar(serie.id, {
          rrule: cortarSerie(serie.rrule, partesLocais(new Date(original)).dia),
        });
      } else {
        await repo.apagarLogico(serie.id);
      }
      return json(200, { ok: true });
    }

    if (acao === "marcar") {
      const { status } = lido.dados as {
        status: "aconteceu" | "cancelado" | null;
      };
      await repo.gravarExcecao(serie.id, creator.id, original!, { status });
      return json(200, { ok: true });
    }

    const a = lido.dados as { novoInicio: string; novoFim: string };
    if (ms(a.novoFim) <= ms(a.novoInicio))
      return json(400, { erro: "horario" });
    await repo.gravarExcecao(serie.id, creator.id, original!, {
      status: "adiado",
      novoInicio: iso(a.novoInicio),
      novoFim: iso(a.novoFim),
    });
    return json(200, { ok: true });
  } catch (e) {
    deps.log.error({
      evento: "agenda_falha",
      acao,
      tipo: e instanceof Error ? e.name : typeof e,
    });
    return json(500, { erro: "interno" });
  }
}
