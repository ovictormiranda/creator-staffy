// 09: lista da aba Produtos — quem entra, etapa, selo, resumo e foto de cada produto.
import { situacaoAmostra, type SituacaoAmostra } from "./amostras";
import {
  etapaDoProduto,
  placar,
  resumoDaEtapa,
  type FiltroProduto,
  type ResumoSessao,
} from "./etapas";

export interface ProdutoBase {
  id: string;
  nome: string;
  nicho: string | null;
  dados: Record<string, unknown> | null;
  criadoEm: string;
  teste: boolean;
}
export interface ProdutoDaLista {
  /** 16: prazo da amostra (sem = antigo). */
  amostra?: SituacaoAmostra;
  id: string;
  nome: string;
  nicho: string;
  fotoUrl: string | null;
  etapa: FiltroProduto;
  selo: string;
  resumo: string;
  criadoEm: string;
}
export interface FotoProduto {
  id: string;
  chave: string;
}

const ANTIGO = situacaoAmostra(null, [], "2000-01-01");

export const nomeDoProduto = (p: Pick<ProdutoBase, "nome" | "dados">) =>
  (typeof p.dados?.apelido === "string" && p.dados.apelido.trim()) || p.nome;
export function fotosDoProduto(
  dados: Record<string, unknown> | null,
): FotoProduto[] {
  const xs = Array.isArray(dados?.fotos) ? (dados!.fotos as unknown[]) : [];
  return xs.filter(
    (f): f is FotoProduto =>
      !!f &&
      typeof (f as FotoProduto).id === "string" &&
      typeof (f as FotoProduto).chave === "string",
  );
}
/** 1ª foto enviada; senão a capa escolhida/aprovada (como o Estúdio). */
export function fotoDoProduto(
  dados: Record<string, unknown> | null,
  capaVideoId: string | null | undefined,
): string | null {
  const f = fotosDoProduto(dados)[0];
  if (f) return `/api/media/foto/${f.id}`;
  return capaVideoId ? `/api/media/capa/${capaVideoId}` : null;
}
/** "03/12" de um instante, no fuso de São Paulo. */
export const diaCurto = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(iso));

const SELO: Record<FiltroProduto, string> = {
  todos: "",
  sem_curadoria: "Sem curadoria",
  para_gravar: "Para gravar",
  em_edicao: "Em edição",
  para_revisar: "Para revisar",
  finalizados: "Finalizado",
};

export function montarLista(
  produtos: ProdutoBase[],
  amostras: { produtoId: string; status: string }[],
  roteiros: Set<string>,
  resumos: ResumoSessao[],
  capas: Record<string, string | null>,
  /** 16: situação da amostra por produto (calculada com situacaoAmostra). */
  situacoes: Record<string, SituacaoAmostra> = {},
): ProdutoDaLista[] {
  const tenho = new Set(
    amostras.filter((a) => a.status === "tenho" || a.status === "pedi").map((a) => a.produtoId),
  );
  const validas = resumos.filter((r) => !r.teste && !r.naLixeira);
  return produtos
    .filter((p) => !p.teste)
    .map((p) => {
      const minhas = validas
        .filter((r) => r.produtoId === p.id)
        .sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));
      if (!tenho.has(p.id) && !minhas.length) return null;
      const temRoteiro = roteiros.has(p.id);
      const etapa = etapaDoProduto({ temRoteiro }, minhas);
      const ultima = minhas[0];
      let selo = SELO[etapa];
      if (etapa === "para_revisar") selo += ` · ${ultima.pendentes}`;
      if (etapa === "finalizados") {
        const f = placar(minhas).faltam;
        if (f > 0) selo += ` · faltam postar ${f}`;
      }
      const resumo = ultima
        ? `${diaCurto(ultima.criadaEm)} · ${resumoDaEtapa(ultima)}`
        : temRoteiro
          ? "curadoria pronta"
          : "sem curadoria ainda";
      const atividade = [p.criadoEm, ultima?.criadaEm ?? ""].sort().at(-1)!;
      const item: ProdutoDaLista = {
        id: p.id,
        nome: nomeDoProduto(p),
        nicho: p.nicho ?? "",
        fotoUrl: fotoDoProduto(p.dados, capas[p.id]),
        etapa,
        selo,
        resumo,
        criadoEm: p.criadoEm,
        amostra: situacoes[p.id] ?? ANTIGO,
      };
      return { item, atividade };
    })
    .filter((x): x is { item: ProdutoDaLista; atividade: string } => !!x)
    .sort(
      (a, b) =>
        b.atividade.localeCompare(a.atividade) ||
        a.item.nome.localeCompare(b.item.nome, "pt-BR"),
    )
    .map((x) => x.item);
}

/** 16: o que pede atenção no filtro Amostras (contando ou vencido). */
export function contarAmostras(xs: ProdutoDaLista[]): number {
  return xs.filter((x) => x.amostra?.estado === "contando" || x.amostra?.estado === "vencido").length;
}

export function contarFiltros(
  xs: ProdutoDaLista[],
): Record<FiltroProduto, number> {
  const r: Record<FiltroProduto, number> = {
    todos: xs.length,
    sem_curadoria: 0,
    para_gravar: 0,
    em_edicao: 0,
    para_revisar: 0,
    finalizados: 0,
  };
  for (const x of xs) r[x.etapa]++;
  return r;
}
