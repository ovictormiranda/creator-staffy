// Prompts da IA, portados do protótipo (gerarIA e gerarRoteiro, app.js:101-111 e 653-660). Montados só no
// servidor: o navegador nunca manda texto de prompt.
import { z } from "zod";
import { temTamanhos } from "@/lib/preparacao/produtos";
import type { Curadoria, RoteiroProduto } from "@/lib/preparacao/tipos";

export type TipoItem = "gancho" | "modulo" | "cta";
export interface ContextoItem {
  produto: RoteiroProduto;
  atuais: string[];
  exemplos: Curadoria["exemplos"];
  edicoes: { antes: string; depois: string }[];
  /** 28: bloco do formato do roteiro */
  bloco?: string;
}

const PEDIDO: Record<TipoItem, string> = {
  gancho:
    "UM gancho (primeira frase do vídeo, até ~20 palavras, fala natural em PT-BR, pode usar R$[X] no lugar do preço) com headline curta pra tela e uma ação de câmera",
  cta: 'UM CTA final curto e leve que mencione o "carrinho laranja"',
  modulo: 'UM módulo de corpo (uma frase sobre um atributo real do produto, formato "Atributo: \\"fala\\"")',
};
const SAIDA: Record<TipoItem, string> = {
  gancho: '{"tipo":"…","texto":"…","headline":"…","acao":"…"}',
  cta: '{"texto":"…"}',
  modulo: '{"texto":"…"}',
};

export function promptItem(tipo: TipoItem, c: ContextoItem): string {
  const ex = c.exemplos
    .slice(0, 15)
    .map((e) => "- [" + e.t + "] " + e.g + (e.h ? " | headline: " + e.h : ""))
    .join("\n");
  const atuais = c.atuais.map((t) => "- " + t).join("\n");
  const edits = c.edicoes
    .slice(-8)
    .map((e) => "- antes: " + e.antes + "\n  depois: " + e.depois)
    .join("\n");
  return (
    "Você ajuda uma creator de TikTok Shop (nicho " + c.produto.nicho + ') a montar o roteiro de gravação do produto "' + c.produto.nome + '".\n\n' +
    "Contexto do produto:\n" + (c.produto.contexto || []).join("\n") +
    (c.bloco ? "\n\n" + c.bloco + "\nSiga o FORMATO acima: ele vale mais que o formato padrão pedido abaixo." : "") +
    "\n\nJá estão no roteiro (não repita nem parafraseie):\n" + atuais +
    "\n\nGanchos virais reais do nicho, só como referência de estrutura (ADAPTE, nunca copie):\n" + ex +
    (edits ? "\n\nComo ela costuma editar as sugestões (siga esse jeito de falar):\n" + edits : "") +
    "\n\nEscreva " + PEDIDO[tipo] + ". Tom: conversa de amiga, simples, sem exagero, sem emoji na fala. Responda só com JSON: " + SAIDA[tipo]
  );
}

export interface ContextoRoteiro {
  nome: string;
  nicho: string;
  categoria?: string;
  refs: { autor: string; views?: number; ini?: string }[];
  exemplos: Curadoria["exemplos"];
  /** 09: o que ela escreveu sobre o produto e quantas fotos vão junto. */
  descricao?: string;
  fotos?: number;
}

/** Prompt de curadoria de antes do plano 18 — fica só para o comparativo (scripts/comparar-curadoria.mts). */
export function promptRoteiro(c: ContextoRoteiro): string {
  const vids = c.refs.map((r) => "- " + r.autor + " (" + (r.views ?? 0) + " views): " + (r.ini ?? "")).join("\n");
  const ex = c.exemplos
    .slice(0, 12)
    .map((e) => "- [" + e.t + "] " + e.g)
    .join("\n");
  return (
    "Você monta roteiros de gravação pra uma creator de TikTok Shop (nicho " + c.nicho +
    '). Tom: conversa de amiga, simples, CTA leve com "carrinho laranja". Ela sempre diz o tamanho que usa ("uso P e visto 36") em roupas.\n\n' +
    "Produto: " + c.nome + (c.categoria ? "\nCategoria: " + c.categoria : "") +
    (c.descricao?.trim() ? "\nDescrição dela: " + c.descricao.trim() : "") +
    (c.fotos ? "\nVão junto " + c.fotos + (c.fotos === 1 ? " foto" : " fotos") + " do produto: use o que dá para ver nelas (cor, tecido, detalhes)." : "") +
    (vids ? "\n\nVídeos desse produto que viralizaram:\n" + vids : "") +
    "\n\nGanchos virais do nicho (estrutura de referência — ADAPTE, nunca copie):\n" + ex +
    "\n\nMonte o roteiro com fatos plausíveis do produto; quando não souber um dado (preço, tecido, tamanho, tom), use [colchetes] pra ela preencher.\n" +
    'Responda só JSON:\n{"nome":"nome curto do produto","substantivo":"como ela chamaria o produto na fala, ex: essa blusa","contexto":["3 a 4 dicas curtas do que funciona pra esse produto"],"ganchos":[16 itens {"tipo":"…","texto":"fala de até ~20 palavras","headline":"até 8 palavras","acao":"ação de câmera"}],"modulos":[14 itens "Atributo: \\"fala\\""],"ctas":[6 frases curtas],"curtos":[6 ideias de vídeos de 6–9s só com música]}' +
    (temTamanhos(c.nicho) ? "\nOs módulos são atributos do corpo do vídeo; NÃO inclua tamanhos (eu adiciono)." : "")
  );
}

/** JSON da resposta do modelo, com ou sem cercas de código e texto em volta. */
export function lerJson(texto: string): unknown {
  const t = texto.replace(/```(?:json)?/gi, "");
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(t.slice(a, b + 1));
  } catch {
    return null;
  }
}

const curto = (max: number) => z.string().trim().max(max).optional().default("");
export const itemGancho = z.object({ tipo: curto(60), texto: z.string().trim().min(1).max(400), headline: curto(120), acao: curto(200) });
export const itemTexto = z.object({ texto: z.string().trim().min(1).max(400) });
