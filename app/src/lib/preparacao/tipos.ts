// Formas do protótipo (creatoros/produto/app/app.js), usadas como estão no banco (sessoes.config/roteiro/tempos
// e roteiros.conteudo). Chaves desconhecidas passam adiante sem se perder.

export type Origem = "roteiro" | "banco" | "ia" | "editado" | "escrito" | "formato" | "modelo";
export type Kind = "ganchos" | "ctas" | "modulos";
export type Corpo = "12" | "23" | "34";

export interface ItemGancho {
  tipo?: string;
  texto: string;
  headline?: string;
  acao?: string;
  ref?: string;
  link?: string;
  origem?: string;
  base?: string;
  formato?: string;
  [k: string]: unknown;
}
export interface ItemTexto {
  texto: string;
  origem?: string;
  [k: string]: unknown;
}
export interface Slot<T> {
  hist: T[];
  i: number;
}
export interface Modulo {
  texto: string;
  obrig: boolean;
  orig?: string | null;
  origem?: string;
  hist?: ItemTexto[];
  i?: number;
  [k: string]: unknown;
}
export interface Beat {
  cena: string;
  o_que: string;
  seg?: number;
  orig?: string;
}
export type Pausa = [number, number | null];

export interface Sessao {
  id: string;
  tipo?: "normal" | "unico" | "avulso";
  /** 28: formato do roteiro de onde a sessão nasceu (livre quando ausente) e as cores que ele usa */
  formato_roteiro?: string;
  cores_modo?: string;
  cores_roteiro?: string[];
  status: string;
  produto_id: string | null;
  ganchos: Slot<ItemGancho>[];
  ctas: Slot<ItemTexto>[];
  modulos: Modulo[];
  mod_sel: number[];
  feitos?: Record<string, unknown>;
  cen?: number | null;
  cen_req?: boolean;
  modo?: string | null;
  corpo?: Corpo;
  nvid?: number;
  gextra?: ItemGancho[];
  pausas?: { prep?: Pausa[]; rec?: Pausa[]; [k: string]: Pausa[] | undefined };
  prep_ini?: number | null;
  prep_fim?: number | null;
  rec_ini?: number | null;
  rec_fim?: number | null;
  beats?: Beat[];
  formato?: string;
  formato_nome?: string;
  produto_nome?: string;
  [k: string]: unknown;
}

export interface FormatoProduto {
  k: string;
  n?: number;
  med?: number;
  ex?: { autor: string; link: string; views?: number };
  gancho?: { texto: string; headline?: string; acao?: string };
  roteiro?: Beat[];
}
export interface RoteiroProduto {
  nome: string;
  apelido?: string;
  nicho: string;
  contexto: string[];
  ganchos: ItemGancho[];
  ganchos_alt: ItemGancho[];
  modulos: { texto: string; obrig?: boolean }[];
  ctas: string[];
  ctas_alt: string[];
  formatos?: FormatoProduto[];
  refs?: { autor: string; link: string; views?: number; ini?: string }[];
  curtos?: string[];
  origem?: string;
  [k: string]: unknown;
}
export interface Formato {
  nome: string;
  tipo: "gancho" | "unico" | "ambos";
  desc: string;
  como: string;
}
export interface Template {
  tipo: string;
  texto: string;
  headline?: string;
  acao?: string;
  ref?: string;
  link?: string;
  nichos: string;
}
/** Gancho real de referência: tipo, fala, headline, views, @creator e link do vídeo (18). */
export interface Exemplo {
  t: string;
  g: string;
  h?: string;
  v?: number;
  c?: string;
  l?: string;
}

export interface Curadoria {
  exemplos: Exemplo[];
  /** 18: exemplos globais de todos os nichos (para completar nicho sem banco). */
  exemplosDeTodos: Exemplo[];
  modulosBase: string[];
  templates: Template[];
  ctax: string[];
  formatos: Record<string, Formato>;
}
