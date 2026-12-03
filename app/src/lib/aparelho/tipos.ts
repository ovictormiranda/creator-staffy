// Resultado do teste do aparelho (07c0). O 07c2/07c3 leem este formato para decidir os jeitos de gravar.

export type Estado = "ok" | "nao_suportado" | "negado" | "erro";

export interface Camera {
  estado: Estado;
  largura?: number;
  altura?: number;
  qps?: number;
  maxLargura?: number;
  maxAltura?: number;
  maxQps?: number;
  /** Só quando o microfone falhou e a câmera abriu sem ele. */
  microfone?: Estado;
  erro?: string;
}

export interface Gravacao {
  estado: Estado;
  formato?: string;
  largura?: number;
  altura?: number;
  duracaoS?: number;
  bytes?: number;
  mbps?: number;
  erro?: string;
}

export type RespostaJanela = "ficou" | "sumiu" | "nem_apareceu";
export type RespostaNumero = "sim" | "parou" | "nao_reparei";

export interface Janela {
  estado: Estado;
  abriu: boolean;
  abertaAoVoltar: boolean | null;
  foraS: number | null;
  botoes: string[];
  resposta: RespostaJanela | null;
  numero: RespostaNumero | null;
  erro?: string;
}

export interface Ambiente {
  ua: string;
  standalone: boolean;
  telaL: number;
  telaA: number;
  livreMB: number | null;
  wakeLock: boolean;
}

export interface Resultado {
  versao: 1;
  camera: Camera;
  gravacao: Gravacao;
  janela: Janela;
  ambiente: Ambiente;
}

/** Checagem rápida na hora, sem pedir permissão. */
export interface AoVivo {
  camera: boolean;
  gravador: boolean;
  janela: boolean;
  /** Armazenamento do app no aparelho (OPFS): a câmera no app guarda os takes nele. */
  armazenamento: boolean;
}

export type Jeito = { jeito: 1 | 2 | 3; aviso?: "nao_testado" };
