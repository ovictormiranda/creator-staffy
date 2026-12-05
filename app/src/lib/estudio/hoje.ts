// Regras da tela Hoje: cards de "Meus produtos", histórico com filtros e quantos vídeos esperam revisão.
import { sessaoFeita } from "@/lib/agenda/legado";
import { partesLocais } from "@/lib/agenda/tempo";

export interface ProdutoHoje {
  id: string;
  nome: string;
  dados: Record<string, unknown> | null;
}
export interface SessaoHoje {
  id: string;
  produtoId: string | null;
  status: string;
  criadaEm: string;
  teste: boolean;
  naLixeira: boolean;
  tipo: string;
}
export interface VideoHoje {
  id: string;
  sessaoId: string;
  status: string;
  postado: boolean;
  temCapa: boolean;
  criadoEm: string;
  naLixeira: boolean;
  arquivado: boolean;
}
export interface CardProduto {
  id: string;
  nome: string;
  fotoVideoId: string | null;
  sessoes: number;
  videos: number;
  aprovados: number;
  postados: number;
}
export type FiltroHistorico = "todos" | "gravados" | "postados";
export interface LinhaHistorico {
  sessaoId: string;
  titulo: string;
  dia: string;
  status: string;
  videos: number;
  aprovados: number;
  postados: number;
  teste: boolean;
}

const contaveis = (sessoes: SessaoHoje[]) =>
  sessoes.filter((s) => !s.teste && !s.naLixeira);
const nomeDe = (p: ProdutoHoje) =>
  (typeof p.dados?.apelido === "string" && p.dados.apelido.trim()) || p.nome;

export function montarProdutos(
  produtos: ProdutoHoje[],
  amostras: { produtoId: string; status: string }[],
  sessoes: SessaoHoje[],
  videos: VideoHoje[],
): CardProduto[] {
  const ses = contaveis(sessoes);
  const tenho = new Set(
    amostras.filter((a) => a.status === "tenho").map((a) => a.produtoId),
  );
  const vids = videos.filter((v) => !v.naLixeira);
  const cards = produtos
    .map((p) => {
      const minhas = ses.filter((s) => s.produtoId === p.id);
      const ids = new Set(minhas.map((s) => s.id));
      const meus = vids.filter((v) => ids.has(v.sessaoId));
      const aprovadosComCapa = meus
        .filter((v) => v.status === "aprovado" && v.temCapa)
        .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
      const escolhida =
        typeof p.dados?.foto_video_id === "string"
          ? meus.find((v) => v.id === p.dados!.foto_video_id && v.temCapa)
          : undefined;
      const ultima =
        minhas
          .map((s) => s.criadaEm)
          .sort()
          .at(-1) ?? "";
      return {
        ultima,
        entra: tenho.has(p.id) || minhas.length > 0,
        card: {
          id: p.id,
          nome: nomeDe(p),
          fotoVideoId: escolhida?.id ?? aprovadosComCapa[0]?.id ?? null,
          sessoes: minhas.length,
          videos: meus.length,
          aprovados: meus.filter((v) => v.status === "aprovado").length,
          postados: meus.filter((v) => v.postado).length,
        },
      };
    })
    .filter((x) => x.entra);
  return cards
    .sort(
      (a, b) =>
        Number(!!b.card.fotoVideoId) - Number(!!a.card.fotoVideoId) ||
        b.ultima.localeCompare(a.ultima) ||
        a.card.nome.localeCompare(b.card.nome, "pt-BR"),
    )
    .map((x) => x.card);
}

export function montarHistorico(
  sessoes: SessaoHoje[],
  videos: VideoHoje[],
  nomes: Map<string, string>,
  filtro: FiltroHistorico,
  verTestes: boolean,
): LinhaHistorico[] {
  const vids = videos.filter((v) => !v.naLixeira);
  return [...sessoes]
    .sort((a, b) => b.criadaEm.localeCompare(a.criadaEm))
    .filter((s) => !s.naLixeira && (verTestes || !s.teste))
    .map((s) => {
      const meus = vids.filter((v) => v.sessaoId === s.id);
      return {
        sessaoId: s.id,
        titulo:
          (s.produtoId && nomes.get(s.produtoId)) ||
          (s.tipo === "avulso" ? "Vídeo avulso" : "Sessão"),
        dia: partesLocais(new Date(s.criadaEm)).dia,
        status: s.status,
        videos: meus.length,
        aprovados: meus.filter((v) => v.status === "aprovado").length,
        postados: meus.filter((v) => v.postado).length,
        teste: s.teste,
      };
    })
    .filter(
      (l) =>
        filtro === "todos" ||
        (filtro === "gravados" ? sessaoFeita(l.status) : l.postados > 0),
    );
}

export function paraRevisar(videos: VideoHoje[]): number {
  return videos.filter(
    (v) => v.status === "pendente" && !v.naLixeira && !v.arquivado,
  ).length;
}

/** Aprovados que ainda não foram marcados como postados (o cartão "Falta postar"). */
export function faltaPostar(videos: VideoHoje[]): number {
  return videos.filter(
    (v) =>
      v.status === "aprovado" && !v.postado && !v.naLixeira && !v.arquivado,
  ).length;
}

const EM_ANDAMENTO = new Set(["preparando", "pronto", "gravando", "bruto"]);
/** Produto → sessão normal mais recente ainda antes de ir para edição (para o card do produto levar à etapa certa). */
export function emPreparo(
  sessoes: SessaoHoje[],
): Record<string, { id: string; status: string }> {
  const r: Record<string, { id: string; status: string; em: string }> = {};
  for (const s of sessoes) {
    if (
      !s.produtoId ||
      s.teste ||
      s.naLixeira ||
      s.tipo !== "normal" ||
      !EM_ANDAMENTO.has(s.status)
    )
      continue;
    if (!r[s.produtoId] || s.criadaEm > r[s.produtoId].em)
      r[s.produtoId] = { id: s.id, status: s.status, em: s.criadaEm };
  }
  return Object.fromEntries(
    Object.entries(r).map(([p, x]) => [p, { id: x.id, status: x.status }]),
  );
}

/**
 * 07h: os 4 contadores fixos do Estúdio — gravações esperando o bruto e em edição (job na fila ou andando),
 * vídeos para revisar e aprovados sem postar. Fora sessões de teste e da lixeira (mesma regra do Acervo).
 */
export function contadoresDoEstudio(
  sessoes: SessaoHoje[],
  videos: VideoHoje[],
  andando: string[],
): {
  faltaEnviar: number;
  emEdicao: number;
  paraRevisar: number;
  faltaPostar: number;
} {
  const validas = sessoes.filter((s) => !s.teste && !s.naLixeira);
  const ids = new Set(validas.map((s) => s.id));
  const vs = videos.filter((v) => ids.has(v.sessaoId));
  return {
    faltaEnviar: validas.filter((s) => s.status === "bruto").length,
    emEdicao: new Set(andando.filter((id) => ids.has(id))).size,
    paraRevisar: paraRevisar(vs),
    faltaPostar: faltaPostar(vs),
  };
}
