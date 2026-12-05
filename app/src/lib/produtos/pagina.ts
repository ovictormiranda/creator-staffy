// 09: o que a página do produto mostra — cabeçalho, marcas, placar, etapa, curadoria, brutos e edições.
import { edicoes } from "@/lib/acervo/regras";
import type { BrutoA, JobA, VideoA } from "@/lib/acervo/tipos";
import { rotuloNivel } from "@/lib/edicao/niveis";
import type { RoteiroProduto } from "@/lib/preparacao/tipos";
import { etapaDaSessao, placar, type Etapa, type ResumoSessao } from "./etapas";
import { diaCurto, fotoDoProduto, fotosDoProduto, nomeDoProduto } from "./lista";

export type EstadoIa = "montando" | "pronta" | "falhou";
/** Geração que passou disso sem terminar caiu (a função da Vercel morreu). */
export const MONTANDO_MAX_MS = 5 * 60_000;

export function estadoIa(
  dados: Record<string, unknown> | null,
  agora: Date,
): EstadoIa | null {
  const c = dados?.curadoria_ia as
    { estado?: unknown; desde?: unknown } | undefined;
  if (!c || typeof c !== "object") return null;
  if (c.estado === "montando") {
    const desde = typeof c.desde === "string" ? Date.parse(c.desde) : NaN;
    return Number.isFinite(desde) && agora.getTime() - desde <= MONTANDO_MAX_MS
      ? "montando"
      : "falhou";
  }
  return c.estado === "pronta" || c.estado === "falhou" ? c.estado : null;
}

const ORIGEM: Record<string, string> = {
  ia: "montada pela IA",
  banco: "montada por você",
  similar: "copiada de um produto parecido",
  curadoria: "curadoria profunda",
};
const FRASE_DO_BANCO = "Produto adicionado por você.";

export interface EntradaPagina {
  produto: {
    id: string;
    nome: string;
    nicho: string | null;
    dados: Record<string, unknown> | null;
    criadoEm: string;
  };
  tenho: boolean;
  roteiro: RoteiroProduto | null;
  /** sessões deste produto */
  resumos: ResumoSessao[];
  /** brutos, jobs e vídeos das sessões deste produto */
  acervo: { brutos: BrutoA[]; jobs: JobA[]; videos: VideoA[] };
  capaVideoId: string | null;
  agora: Date;
}
export interface EdicaoDoProduto {
  chave: string;
  titulo: string;
  enviadaEm: string;
  videos: number;
  revisados: number;
  botao: "Revisar" | "Ver";
  href: string;
  /** 12: edição ainda sem vídeo — "na fila", "editando", "precisou de ajuda", "deu erro" */
  situacao?: string;
}

const SITUACAO: Record<string, string> = { na_fila: "na fila", processando: "editando", precisa_ajuda: "precisou de ajuda", erro: "deu erro" };
export interface PaginaProduto {
  cabecalho: {
    nome: string;
    nicho: string;
    desde: string;
    fotoUrl: string | null;
  };
  marcas: { tenho: boolean; gravado: boolean };
  placar: ReturnType<typeof placar>;
  etapa: Etapa | null;
  curadoria: {
    ganchos: number;
    modulos: number;
    ctas: number;
    origem: string | null;
    ideias: string[];
    estadoIa: EstadoIa | null;
  };
  abrirCuradoriaHref: string | null;
  brutos: {
    id: string;
    nome: string;
    duracaoS: number | null;
    criadoEm: string;
    sessaoId: string;
    verHref: string | null;
    mandarHref: string | null;
  }[];
  edicoes: EdicaoDoProduto[];
  textosHref: string;
  /** 11: quantas fotos ela já mandou (até 3) */
  fotos: number;
}

const DEPOIS_DA_GRAVACAO = new Set<Etapa>(["edicao", "revisao", "finalizado"]);

export function paginaDoProduto(e: EntradaPagina): PaginaProduto {
  const { produto, roteiro } = e;
  const nome = nomeDoProduto(produto);
  const sessoes = e.resumos.filter((r) => !r.teste && !r.naLixeira);
  const recentes = [...sessoes].sort((a, b) =>
    b.criadaEm.localeCompare(a.criadaEm),
  );
  const emOrdem = [...recentes].reverse();
  const ids = new Set(sessoes.map((r) => r.id));
  const emCuradoria = recentes.find((r) => etapaDaSessao(r) === "curadoria");
  const ia = estadoIa(produto.dados, e.agora);

  const eds = emOrdem.flatMap((r, i) => {
    const lista = edicoes(r.id, e.acervo.jobs, e.acervo.videos);
    // 12: a edição mais nova ainda sem vídeo (na fila, editando, parada) ganha linha própria — não some nem esconde a anterior
    const ultimo = e.acervo.jobs.filter((j) => j.sessaoId === r.id).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm)).at(-1);
    const nova =
      ultimo && SITUACAO[ultimo.status] && !e.acervo.videos.some((v) => v.jobId === ultimo.id && v.status !== "barrado") ? ultimo : null;
    const total = lista.length + (nova ? 1 : 0);
    const titulo = (k: number, nivel: string | undefined) => {
      const partes = [`Sessão ${i + 1} de ${nome}`];
      if (total > 1) partes.push(`edição ${k + 1}`);
      if (nivel === "pro_max") partes.push(rotuloNivel("pro_max"));
      return partes.join(" · ");
    };
    const linhas = lista.map((ed, k): EdicaoDoProduto => {
      const pend = ed.videos.filter((v) => v.status === "pendente").length;
      return {
        chave: ed.chave,
        titulo: titulo(k, ed.nivel),
        enviadaEm: ed.data,
        videos: ed.videos.length,
        revisados: ed.videos.length - pend,
        botao: pend > 0 ? "Revisar" : "Ver",
        href:
          pend > 0
            ? `/app/sessao/${r.id}?edicao=${ed.chave}`
            : `/app/acervo?parte=editados&sessao=${r.id}`,
      };
    });
    if (nova) {
      linhas.push({
        chave: nova.id,
        titulo: titulo(lista.length, nova.nivel),
        enviadaEm: nova.criadoEm,
        videos: 0,
        revisados: 0,
        situacao: SITUACAO[nova.status],
        botao: "Ver",
        href: `/app/sessao/${r.id}`,
      });
    }
    return linhas;
  });
  const comEdicao = recentes.find((r) =>
    e.acervo.videos.some((v) => v.sessaoId === r.id),
  );

  return {
    cabecalho: {
      nome,
      nicho: produto.nicho ?? "",
      desde: diaCurto(produto.criadoEm),
      fotoUrl: fotoDoProduto(produto.dados, e.capaVideoId),
    },
    marcas: {
      tenho: e.tenho,
      gravado: sessoes.some((r) => DEPOIS_DA_GRAVACAO.has(etapaDaSessao(r))),
    },
    placar: placar(sessoes),
    etapa: recentes[0] ? etapaDaSessao(recentes[0]) : null,
    curadoria: {
      ganchos: roteiro?.ganchos.length ?? 0,
      modulos: roteiro?.modulos.length ?? 0,
      ctas: roteiro?.ctas.length ?? 0,
      origem: roteiro ? (ORIGEM[roteiro.origem ?? ""] ?? null) : null,
      ideias:
        roteiro?.origem === "ia"
          ? roteiro.contexto.filter((t) => t !== FRASE_DO_BANCO)
          : [],
      estadoIa: ia,
    },
    abrirCuradoriaHref: emCuradoria
      ? `/app/sessao/${emCuradoria.id}`
      : roteiro
        ? `/app/sessao/nova?produto=${produto.id}`
        : null,
    brutos: e.acervo.brutos
      .filter((b) => ids.has(b.sessaoId))
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
      .map((b) => ({
        id: b.id,
        nome: b.nome,
        duracaoS: b.duracaoS,
        criadoEm: b.criadoEm,
        sessaoId: b.sessaoId,
        verHref: b.apagado ? null : `/api/media/bruto/${b.id}`,
        mandarHref:
          sessoes.find((r) => r.id === b.sessaoId)?.status === "bruto"
            ? `/app/sessao/${b.sessaoId}`
            : null,
      })),
    edicoes: eds.reverse(),
    textosHref: comEdicao
      ? `/app/acervo?parte=editados&sessao=${comEdicao.id}`
      : "/app/acervo?parte=editados",
    fotos: fotosDoProduto(produto.dados).length,
  };
}
