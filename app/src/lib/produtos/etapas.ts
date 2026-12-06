// 09: regra única das etapas de uma gravação (Curadoria → Finalizado), do produto e do placar.
export type Etapa = "curadoria" | "gravacao" | "edicao" | "revisao" | "finalizado";
export const ETAPAS: Etapa[] = ["curadoria", "gravacao", "edicao", "revisao", "finalizado"];
export const ROTULO_ETAPA: Record<Etapa, string> = {
  curadoria: "Curadoria",
  gravacao: "Gravação",
  edicao: "Edição",
  revisao: "Revisão",
  finalizado: "Finalizado",
};

/** Uma sessão como vem de `resumo_sessoes`; contagens são da edição atual. */
export interface ResumoSessao {
  id: string;
  produtoId: string | null;
  status: string;
  criadaEm: string;
  teste: boolean;
  naLixeira: boolean;
  tipo: string;
  andando: boolean;
  total: number;
  pendentes: number;
  aprovados: number;
  postados: number;
  ganchos: number;
  ganchosFeitos: number;
}

const CURADORIA = new Set(["preparando", "pronto"]);
const GRAVACAO = new Set(["gravando", "bruto"]);

export function etapaDaSessao(s: ResumoSessao): Etapa {
  if (CURADORIA.has(s.status)) return "curadoria";
  if (GRAVACAO.has(s.status)) return "gravacao";
  // validada sem nenhum vídeo visível (todos barrados ou na lixeira) não espera edição nenhuma
  if (s.status === "validado" && s.total === 0 && !s.andando) return "finalizado";
  if (s.andando || s.total === 0) return "edicao";
  if (s.pendentes > 0) return "revisao";
  return "finalizado";
}

export function placar(xs: Pick<ResumoSessao, "total" | "aprovados" | "postados">[]): { produzidos: number; aprovados: number; postados: number; faltam: number } {
  const produzidos = xs.reduce((a, x) => a + x.total, 0);
  const aprovados = xs.reduce((a, x) => a + x.aprovados, 0);
  const postados = xs.reduce((a, x) => a + x.postados, 0);
  return { produzidos, aprovados, postados, faltam: Math.max(0, aprovados - postados) };
}

export function resumoDaEtapa(s: ResumoSessao): string {
  switch (etapaDaSessao(s)) {
    case "curadoria":
      return s.ganchos > 0 ? `${s.ganchosFeitos} de ${s.ganchos} ganchos` : "montando o roteiro";
    case "gravacao":
      return s.status === "bruto" ? "falta enviar o bruto" : `gravando · ${s.ganchosFeitos} de ${s.ganchos} ganchos`;
    case "edicao":
      return s.andando ? "editando" : "esperando a edição";
    case "revisao":
      return `${s.total} vídeos · ${s.total - s.pendentes} revisados`;
    case "finalizado": {
      const p = placar([s]);
      return p.faltam > 0 ? `${p.produzidos} vídeos · faltam postar ${p.faltam}` : `${p.produzidos} vídeos · todos postados`;
    }
  }
}

export type FiltroProduto = "todos" | "sem_curadoria" | "para_gravar" | "em_edicao" | "para_revisar" | "finalizados";
export const FILTROS_PRODUTO: { id: FiltroProduto; rotulo: string }[] = [
  { id: "todos", rotulo: "Todos" },
  { id: "sem_curadoria", rotulo: "Sem curadoria" },
  { id: "para_gravar", rotulo: "Para gravar" },
  { id: "em_edicao", rotulo: "Em edição" },
  { id: "para_revisar", rotulo: "Para revisar" },
  { id: "finalizados", rotulo: "Finalizados" },
];
const DO_PRODUTO: Record<Etapa, FiltroProduto> = {
  curadoria: "para_gravar",
  gravacao: "para_gravar",
  edicao: "em_edicao",
  revisao: "para_revisar",
  finalizado: "finalizados",
};

const contaveis = (xs: ResumoSessao[]) => xs.filter((x) => !x.teste && !x.naLixeira);
const recentes = (xs: ResumoSessao[]) => [...xs].sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));

export function etapaDoProduto(p: { temRoteiro: boolean }, sessoes: ResumoSessao[]): FiltroProduto {
  const ultima = recentes(contaveis(sessoes))[0];
  if (!ultima) return p.temRoteiro ? "para_gravar" : "sem_curadoria";
  return DO_PRODUTO[etapaDaSessao(ultima)];
}

export type FiltroCuradoria = "andando" | Etapa | "todos";
export const FILTROS_CURADORIA: { id: FiltroCuradoria; rotulo: string }[] = [
  { id: "andando", rotulo: "Andando" },
  ...ETAPAS.map((e) => ({ id: e, rotulo: e === "finalizado" ? "Finalizados" : ROTULO_ETAPA[e] })),
  { id: "todos", rotulo: "Todos" },
];

export function filtrarSessoes(xs: ResumoSessao[], f: FiltroCuradoria, verTestes: boolean): ResumoSessao[] {
  return recentes(xs.filter((x) => !x.naLixeira && (verTestes || !x.teste))).filter((x) => {
    if (f === "todos") return true;
    const e = etapaDaSessao(x);
    return f === "andando" ? e !== "finalizado" : e === f;
  });
}

/** verTestes (11): conta também as sessões de teste, como a lista quando a chave está ligada. */
export function contarEtapas(xs: ResumoSessao[], verTestes = false): Record<Etapa, number> {
  const r: Record<Etapa, number> = { curadoria: 0, gravacao: 0, edicao: 0, revisao: 0, finalizado: 0 };
  for (const x of xs.filter((x) => !x.naLixeira && (verTestes || !x.teste))) r[etapaDaSessao(x)]++;
  return r;
}
