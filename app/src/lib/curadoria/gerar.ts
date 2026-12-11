// 18: a curadoria do Staffy — redator (com as fotos) escreve, crítico dá nota e afia, o código escolhe os 16 sem
// repetir. O crítico nunca derruba a curadoria: se falhar, vale a ordem do redator.
import type { Logger } from "pino";
import type { ImagemIa } from "@/lib/ia/claude";
import { lerJson } from "@/lib/ia/prompts";
import { juntarRoteiroIa } from "@/lib/preparacao/roteiro";
import type { Curadoria, ItemGancho, RoteiroProduto } from "@/lib/preparacao/tipos";
import { escolherExemplos } from "./exemplos";
import type { CoresModo, FormatoK } from "./formatos";
import { tipoDoPlaybook } from "./playbook";
import { promptCritico, promptRedator, respostaCritico, respostaRedator } from "./prompts";
import { selecionar, type Candidato } from "./variedade";

export const LIMITE_REDATOR_MS = 65_000;
export const TOKENS_REDATOR = 12_000;
export const LIMITE_CRITICO_MS = 25_000;

/** A IA respondeu algo que não vira roteiro (o tamanho do texto vai para o log). */
export class IaInutil extends Error {
  constructor(readonly tamanho: number) {
    super(`ia_inutil (${tamanho})`);
  }
}
export const TOKENS_CRITICO = 4_000;

export interface DepsGerar {
  chamar(modelo: string, prompt: string, limiteMs: number, maxTokens: number, imagens: ImagemIa[]): Promise<string>;
  modelo: string;
  log: Pick<Logger, "warn" | "info">;
}

export interface EntradaGerar {
  produto: { id: string; nome: string; nicho: string };
  descricao?: string;
  imagens: ImagemIa[];
  curadoria: Curadoria;
  historico: string[];
  edicoes: { antes: string; depois: string }[];
  comCritico: boolean;
  ganchos: number;
  limiteRedatorMs: number;
  /** 28: formato da gravação e cores da peça */
  formato?: { formato: FormatoK; cores: string[]; coresModo: CoresModo };
}

export async function gerarCuradoria(
  e: EntradaGerar,
  deps: DepsGerar,
): Promise<{ conteudo: RoteiroProduto; critico: "ok" | "falhou" | "pulado" }> {
  const exemplos = escolherExemplos(e.produto.nicho, e.curadoria, e.produto.id);
  const bruto = await deps.chamar(
    deps.modelo,
    promptRedator({
      nome: e.produto.nome,
      nicho: e.produto.nicho,
      descricao: e.descricao,
      fotos: e.imagens.length,
      exemplos,
      historico: e.historico,
      edicoes: e.edicoes,
      ganchos: e.ganchos,
      formato: e.formato,
    }),
    e.limiteRedatorMs,
    TOKENS_REDATOR,
    e.imagens,
  );
  const json = lerJson(bruto);
  const lido = respostaRedator.safeParse(json);
  if (!lido.success || (!lido.data.ganchos.length && !lido.data.modulos.length && !lido.data.ctas.length)) {
    throw new IaInutil(bruto.length);
  }
  const r = lido.data;
  const cands: Candidato[] = r.ganchos.map((g) => ({
    tipo: g.tipo,
    texto: g.texto,
    headline: g.headline,
    acao: g.acao,
    ...(g.base !== undefined && g.base < exemplos.length ? { base: g.base } : {}),
  }));

  let critico: "ok" | "falhou" | "pulado" = "pulado";
  let ordem = cands;
  if (e.comCritico && cands.length) {
    try {
      const resp = await deps.chamar(
        deps.modelo,
        promptCritico({ nome: e.produto.nome, angulos: r.angulos, ganchos: cands, historico: e.historico }),
        LIMITE_CRITICO_MS,
        TOKENS_CRITICO,
        [],
      );
      const notas = respostaCritico.safeParse(lerJson(resp));
      const vistos = new Set<number>();
      const validas = (notas.success ? notas.data.ganchos : [])
        .filter((n) => n.i < cands.length && !vistos.has(n.i) && vistos.add(n.i))
        .sort((a, b) => b.nota - a.nota);
      if (validas.length) {
        const afiados = validas.map((n) => ({
          ...cands[n.i],
          nota: n.nota,
          ...(n.texto ? { texto: n.texto } : {}),
          ...(n.headline ? { headline: n.headline } : {}),
        }));
        ordem = [...afiados, ...cands.filter((_, i) => !vistos.has(i))];
        critico = "ok";
      } else {
        critico = "falhou";
      }
    } catch (erro) {
      critico = "falhou";
      deps.log.warn({ evento: "curadoria_critico_falhou", erro: erro instanceof Error ? erro.message.slice(0, 200) : String(erro) });
    }
  }

  const banco = [...e.curadoria.exemplos, ...e.curadoria.exemplosDeTodos].map((x) => x.g);
  const { escolhidos, resto, repetidos } = selecionar(ordem, { historico: e.historico, banco });
  const item = (c: Candidato): ItemGancho => {
    const ex = c.base !== undefined ? exemplos[c.base] : undefined;
    return {
      tipo: tipoDoPlaybook(c.tipo),
      texto: c.texto,
      headline: c.headline,
      acao: c.acao,
      ref: ex?.c ?? "",
      link: ex?.l ?? "",
      ...(ex ? { base: ex.g } : {}),
      origem: "ia",
    };
  };
  const conteudo = juntarRoteiroIa(
    { nome: r.nome, substantivo: r.substantivo, contexto: r.contexto, ganchos: escolhidos.map(item), modulos: r.modulos, ctas: r.ctas },
    e.produto,
    e.curadoria,
    { ganchosAlt: resto.map(item), ctasAlt: e.curadoria.ctax },
  );
  // 28: o roteiro guarda o formato com que nasceu (a sessão herda; o "Reescrever" segue)
  Object.assign(conteudo, {
    formato_roteiro: e.formato?.formato ?? "livre",
    cores_modo: e.formato?.coresModo ?? "nao",
    cores_roteiro: e.formato?.cores ?? [],
  });
  const brutos = (json as { ganchos?: unknown })?.ganchos;
  deps.log.info({
    evento: "curadoria_gerada",
    critico,
    candidatos: cands.length,
    descartados: Array.isArray(brutos) ? brutos.length - cands.length : 0,
    repetidos: repetidos.length,
    escolhidos: escolhidos.length,
    completadosComBanco: Math.max(0, 16 - escolhidos.length),
  });
  return { conteudo, critico };
}
