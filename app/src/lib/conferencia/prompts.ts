// 26: os dois pedidos da conferência. O avaliador usa só critérios fixos (nunca o gosto dela); o sugestor escreve
// no jeito dela.
import { z } from "zod";
import type { Material } from "./conferencia";

const lista = (m: Material) =>
  [
    "GANCHOS (abrem o vídeo):",
    ...m.ganchos.map((g) => `G${g.k}: ${g.texto}${g.headline ? `  [texto na tela: ${g.headline}]` : ""}`),
    "MÓDULOS (corpo; cada vídeo usa alguns, sorteados):",
    ...m.modulos.map((x) => `M${x.k}: ${x.texto}`),
    "CTAS (fecham o vídeo):",
    ...m.ctas.map((c) => `C${c.k}: ${c.texto}`),
  ].join("\n");

export function promptAvaliador(produto: { nome: string; nicho: string }, m: Material): string {
  return `Você avalia roteiros de vídeos curtos de TikTok Shop antes da gravação. Produto: "${produto.nome}" (${produto.nicho}).
Cada vídeo é montado sorteando 1 gancho + alguns módulos + 1 CTA desta lista. Avalie com critérios fixos, sem levar em conta gosto pessoal:
- ganchos: os 3 primeiros segundos prendem? são específicos do produto? têm variedade?
- entrega: o que cada gancho promete aparece em algum módulo?
- historia: qualquer combinação provável faz sentido do começo ao fim?
- ctas: fecham com um pedido claro e natural?

${lista(m)}

Seja breve: frases de até 15 palavras, no máximo 8 problemas (os que mais pesam), "exige" com até 6 palavras ou null.
Responda só com JSON compacto, sem espaços nem quebras de linha fora dos textos:
{"nota": 0-10 (meio ponto), "justificativa": "2 a 3 frases: o que puxa para cima, o que puxa para baixo e qual ajuste mais sobe a nota",
 "criterios": [{"chave":"ganchos"|"entrega"|"historia"|"ctas","nota":0-10,"frase":"uma frase"}] (os 4),
 "variedade": "aviso curto se há ganchos parecidos demais, ou null",
 "problemas": [{"kind":"ganchos"|"modulos"|"ctas","k":número do item,"problema":"uma frase","prioridade":1-3 (3 = o que mais sobe a nota se for corrigido; 1 = detalhe)}],
 "faltam": [{"gancho": número do gancho, "falta": "o que nenhum módulo entrega"}],
 "marcas": [{"kind":"ganchos"|"modulos"|"ctas","k":número,"papel":"abre"|"mostra"|"prova"|"detalhe"|"preco"|"fecha","exige":"o que precisa estar no mesmo vídeo, ou null"}] (uma por item)}`;
}

export function promptSugestor(
  produto: { nome: string; nicho: string },
  m: Material,
  problemas: { kind: string; k: number; problema: string }[],
  faltam: { gancho: number; falta: string }[],
  jeito: { antes: string; depois: string; aceitou?: boolean }[],
): string {
  const exemplos = jeito.length
    ? `\nO jeito dela (mudanças que ela fez ou decidiu; escreva parecido):\n${jeito.map((e) => `- ${e.aceitou === false ? "recusou trocar" : "trocou"} "${e.antes}" ${e.aceitou === false ? "por" : "→"} "${e.depois}"`).join("\n")}\n`
    : "";
  return `Você ajusta o roteiro de vídeos curtos de TikTok Shop da creator, no jeito dela. Produto: "${produto.nome}" (${produto.nicho}).

${lista(m)}

Problemas encontrados:
${problemas.map((p) => `- ${p.kind === "ganchos" ? "G" : p.kind === "modulos" ? "M" : "C"}${p.k}: ${p.problema}`).join("\n") || "- nenhum"}
Promessas sem módulo:
${faltam.map((f) => `- G${f.gancho}: ${f.falta}`).join("\n") || "- nenhuma"}
${exemplos}
Regras: fala curta, em português do Brasil informal, do jeito que se fala para a câmera; nunca cite marca concorrente nem invente preço ou defeito; mantenha o que já funciona.
Responda só com JSON:
{"sugestoes":[{"kind":"ganchos"|"modulos"|"ctas","k":número do item,"texto":"o texto novo","headline":"texto na tela (só para gancho, opcional)","porque":"uma frase"}],
 "novosModulos":[{"texto":"módulo que entrega uma promessa sem módulo","porque":"uma frase"}]}`;
}

const kind = z.enum(["ganchos", "modulos", "ctas"]);
const n = z.coerce.number();
export const respostaAvaliador = z.object({
  nota: n.min(0).max(10),
  justificativa: z.string().trim().min(1).max(600),
  criterios: z.array(z.object({ chave: z.enum(["ganchos", "entrega", "historia", "ctas"]), nota: n.min(0).max(10), frase: z.string().trim().max(240) })).length(4),
  variedade: z.string().trim().max(240).nullable().optional().transform((x) => x || null),
  problemas: z.array(z.object({ kind, k: z.coerce.number().int(), problema: z.string().trim().max(240), prioridade: z.coerce.number().int().min(1).max(3).catch(1) })).max(40).default([]),
  faltam: z.array(z.object({ gancho: z.coerce.number().int(), falta: z.string().trim().max(240) })).max(20).default([]),
  marcas: z.array(z.object({ kind, k: z.coerce.number().int(), papel: z.string().trim().max(20), exige: z.string().trim().max(160).nullable().optional().transform((x) => x || null) })).max(80).default([]),
});
export const respostaSugestor = z.object({
  sugestoes: z.array(z.object({ kind, k: z.coerce.number().int(), texto: z.string().trim().max(400), headline: z.string().trim().max(120).optional(), porque: z.string().trim().max(240) })).max(40).default([]),
  novosModulos: z.array(z.object({ texto: z.string().trim().max(400), porque: z.string().trim().max(240) })).max(10).default([]),
});
