// 28: formatos de gravação (cada ciclo tem um) e as cores do produto de roupa. O formato vira instruções para o
// redator do Staffy; os de 3 looks travam o vídeo em 3 a 4 módulos.
import { temTamanhos } from "@/lib/preparacao/produtos";

export type FormatoK = "livre" | "tres_formas" | "tres_ocasioes" | "cores" | "unboxing" | "provador" | "teste" | "preco" | "pros_contras";
export type CoresModo = "nao" | "parte" | "todos";
export interface EscolhaFormato {
  formato: FormatoK;
  coresModo: CoresModo;
}

const LOOK = 'Os módulos de corpo são os looks, no formato "Look 1: …", "Look 2: …", "Look 3: …" (de 3 a 6 módulos assim), cada um dizendo como montar e onde usar.';

export const FORMATOS: Record<FormatoK, { nome: string; frase: string; roupa: boolean; looks: boolean; instrucoes: string }> = {
  livre: { nome: "Livre", frase: "O Staffy escolhe os ângulos, como sempre.", roupa: false, looks: false, instrucoes: "" },
  tres_formas: {
    nome: "1 peça 3 formas de usar",
    frase: "A mesma peça montada de 3 jeitos diferentes.",
    roupa: true,
    looks: true,
    instrucoes: `Todos os ganchos prometem mostrar 3 jeitos de usar a MESMA peça (ex.: "3 formas de usar essa saia"). ${LOOK}`,
  },
  tres_ocasioes: {
    nome: "1 peça 3 ocasiões",
    frase: "A mesma peça em 3 ocasiões (trabalho, jantar, fim de semana…).",
    roupa: true,
    looks: true,
    instrucoes: `Todos os ganchos prometem a MESMA peça em 3 ocasiões diferentes (ex.: trabalho, jantar, fim de semana). ${LOOK}`,
  },
  cores: {
    nome: "Cores: quando usar cada uma",
    frase: "Cada cor da peça com a ocasião e a combinação certas.",
    roupa: true,
    looks: true,
    instrucoes: 'Todos os ganchos prometem mostrar quando usar cada cor da peça. Os módulos de corpo são um por cor, no formato "Cor <nome>: …", dizendo com o que combinar e onde usar. Com só 2 cores, acrescente um módulo "As duas cores: …" para fechar 3 looks.',
  },
  unboxing: {
    nome: "Unboxing/react",
    frase: "Abrindo e reagindo, no tom de amiga contando um segredo.",
    roupa: false,
    looks: false,
    instrucoes: "Formato unboxing/react: tom de amiga contando um segredo. Ganchos sobre abrir o pacote e a primeira reação; módulos acompanham o abrir, o primeiro contato e o uso.",
  },
  provador: {
    nome: "Provador com corpo real",
    frase: "Vestindo no corpo real, sem filtro.",
    roupa: true,
    looks: false,
    instrucoes: "Formato provador com corpo real: ganchos sobre vestir de verdade, caimento sem filtro e o tamanho que ela usa; módulos mostram o vestir, o caimento de frente/costas/lado e o movimento.",
  },
  teste: {
    nome: "Teste na câmera",
    frase: "Testando o produto ao vivo, na frente da câmera.",
    roupa: false,
    looks: false,
    instrucoes: "Formato teste na câmera: ganchos prometem um teste feito ao vivo (amassar, lavar, durar, aplicar…); módulos mostram o teste passo a passo e o resultado.",
  },
  preco: {
    nome: "Comparação de preço",
    frase: "Parece caro? Quanto vale de verdade.",
    roupa: false,
    looks: false,
    instrucoes: "Formato comparação de preço: \"parece caro\", \"quanto você acha que custa\". NUNCA cite marca, loja ou produto concorrente. Preço só se ela informou na descrição; senão, use [preço] para ela completar.",
  },
  pros_contras: {
    nome: "Prós e contras",
    frase: "O que tem de bom e o que não é para todo mundo.",
    roupa: false,
    looks: false,
    instrucoes: "Formato prós e contras: o contra só pode vir do que ela escreveu na descrição; nunca invente defeito. Se a descrição não tiver contra, use \"para quem não é\" (perfil de quem não deve comprar).",
  },
};

const ORDEM = Object.keys(FORMATOS) as FormatoK[];
const MODOS: CoresModo[] = ["nao", "parte", "todos"];
export const TRAVA_LOOKS = "Esse formato mostra 3 looks: o vídeo precisa de 3 a 4 módulos.";
export const MAX_CORES = 8;
export const MAX_COR = 24;

export function limparCores(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  const vistas = new Set<string>();
  for (const x of v) {
    if (typeof x !== "string") continue;
    // sem quebra de linha nem caractere de controle: a cor vai para o pedido ao Staffy
    const c = x.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_COR).trim();
    if (!c || vistas.has(c.toLowerCase())) continue;
    vistas.add(c.toLowerCase());
    out.push(c);
    if (out.length === MAX_CORES) break;
  }
  return out;
}

export function formatosDoProduto(nicho: string, cores: string[]): FormatoK[] {
  const roupa = temTamanhos(nicho);
  return ORDEM.filter((k) => (!FORMATOS[k].roupa || roupa) && (k !== "cores" || cores.length >= 2));
}

export function validarFormato(f: string, nicho: string, cores: string[], modo: string): EscolhaFormato | null {
  if (!Object.hasOwn(FORMATOS, f) || !MODOS.includes(modo as CoresModo)) return null;
  const formato = f as FormatoK;
  const roupa = temTamanhos(nicho);
  const cs = roupa ? cores : [];
  if (!formatosDoProduto(nicho, cs).includes(formato)) return null;
  const coresModo: CoresModo = !cs.length ? "nao" : formato === "cores" ? "todos" : (modo as CoresModo);
  return { formato, coresModo };
}

const ehFormato = (f: unknown): f is FormatoK => typeof f === "string" && Object.hasOwn(FORMATOS, f);
export const ehDeLooks = (f: unknown) => ehFormato(f) && FORMATOS[f].looks;
export const formatoDoRoteiro = (r: { formato_roteiro?: unknown }): FormatoK => (ehFormato(r.formato_roteiro) ? r.formato_roteiro : "livre");

export function blocoFormato(f: FormatoK, cores: string[], modo: CoresModo): string {
  const linhas: string[] = [];
  if (f !== "livre") linhas.push(`FORMATO DESTA GRAVAÇÃO: ${FORMATOS[f].nome}. ${FORMATOS[f].instrucoes}`);
  if (cores.length && modo !== "nao") {
    const lista = cores.join(", ");
    linhas.push(
      modo === "todos"
        ? `CORES DA PEÇA: ${lista}. Use as cores em todos os ganchos e módulos em que fizer sentido (nome da cor + com o que combina ou quando usar).`
        : `CORES DA PEÇA: ${lista}. Use as cores em mais ou menos metade dos ganchos e em um módulo por cor; o resto sem falar de cor, para misturar.`,
    );
  }
  return linhas.join("\n");
}
