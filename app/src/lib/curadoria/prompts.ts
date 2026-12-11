// 18: prompts do Staffy para a curadoria — redator (ângulos + ganchos + módulos + CTAs), crítico (nota e escolha)
// e gancho único (Reescrever com o Staffy). Montados só no servidor.
import { z } from "zod";
import { temTamanhos } from "@/lib/preparacao/produtos";
import type { Exemplo } from "@/lib/preparacao/tipos";
import { blocoFormato, ehDeLooks, type CoresModo, type FormatoK } from "./formatos";
import { textoPlaybook } from "./playbook";
import type { Candidato } from "./variedade";

const MAX_HISTORICO = 60;

export interface EntradaRedator {
  nome: string;
  nicho: string;
  descricao?: string;
  fotos: number;
  exemplos: Exemplo[];
  historico: string[];
  edicoes: { antes: string; depois: string }[];
  ganchos: number;
  /** 28: formato da gravação e cores da peça (roupa) */
  formato?: { formato: FormatoK; cores: string[]; coresModo: CoresModo };
}

const views = (v?: number) => (v ? `, ${v.toLocaleString("pt-BR")} views` : "");
const listaExemplos = (ex: Exemplo[]) =>
  ex.map((e, i) => `[${i}] (${e.t}${views(e.v)}) ${e.g}${e.h ? ` | headline: ${e.h}` : ""}`).join("\n");
const listaHistorico = (h: string[]) => h.slice(0, MAX_HISTORICO).map((t) => `- ${t}`).join("\n");
const listaEdicoes = (e: { antes: string; depois: string }[]) =>
  e.slice(0, 8).map((x) => `- antes: ${x.antes}\n  depois: ${x.depois}`).join("\n");

function blocoProduto(nome: string, nicho: string, descricao: string | undefined, fotos: number): string {
  const d = descricao?.trim();
  const linhas = [`PRODUTO: ${nome}`, `Nicho: ${nicho}`];
  if (d) linhas.push(`O que ela escreveu sobre ele: ${d}`);
  if (fotos) linhas.push(`Vão junto ${fotos} ${fotos === 1 ? "foto" : "fotos"} do produto: olhe com atenção (cor, tecido, textura, detalhes, caimento, embalagem) e use o que dá para ver.`);
  if (!d && !fotos) linhas.push("O produto veio sem foto nem descrição: use só o que o nome diz e ponha em [colchetes] tudo o que ela precisa completar.");
  return linhas.join("\n");
}

export function promptRedator(e: EntradaRedator): string {
  const historico = listaHistorico(e.historico);
  const edicoes = listaEdicoes(e.edicoes);
  const formato = e.formato ? blocoFormato(e.formato.formato, e.formato.cores, e.formato.coresModo) : "";
  return [
    `Você é o redator de ganchos do Staffy, a equipe de bastidores de uma creator brasileira de TikTok Shop (nicho ${e.nicho}). Ela grava muitos vídeos do mesmo produto: cada vídeo começa com um gancho diferente. Seu trabalho é escrever ganchos que fazem a pessoa parar de rolar o feed no 1º segundo e ficar até o carrinho laranja.`,
    "",
    blocoProduto(e.nome, e.nicho, e.descricao, e.fotos),
    ...(formato ? ["", formato] : []),
    "",
    "PASSO 1 — ÂNGULOS. Antes de escrever, liste de 6 a 10 ângulos concretos deste produto: o que se vê nas fotos, quem compra e por quê, a dor que resolve, o desejo que desperta, a objeção mais comum, o preço (só se ela disse). Cada gancho nasce de um ângulo.",
    "",
    e.formato && e.formato.formato !== "livre"
      ? `PASSO 2 — GANCHOS. Escreva ${e.ganchos} ganchos originais para ESTE produto. TODOS os ganchos seguem o FORMATO desta gravação; varie os tipos do playbook e a abertura dentro dele (uma editora escolhe os 16 melhores depois).`
      : `PASSO 2 — GANCHOS. Escreva ${e.ganchos} ganchos originais para ESTE produto, cobrindo pelo menos 8 tipos diferentes do playbook e no máximo 3 do mesmo tipo (uma editora escolhe os 16 melhores depois). Varie também a abertura: nada de vários ganchos começando igual.`,
    "",
    textoPlaybook(),
    "",
    "GANCHOS REAIS QUE VIRALIZARAM (para entender estrutura e ritmo; ADAPTE a ideia ao produto, nunca copie as palavras):",
    listaExemplos(e.exemplos) || "(sem exemplos para este nicho)",
    'Se um gancho for adaptação próxima de um desses exemplos, informe "base" com o número do exemplo. No máximo 3 ganchos com "base"; todos os outros são ideias suas.',
    ...(historico
      ? ["", "ELA JÁ RECEBEU ESTAS FRASES EM OUTROS PRODUTOS — não repita, não parafraseie, nem a abertura:", historico]
      : []),
    ...(edicoes ? ["", "COMO ELA EDITA AS SUGESTÕES (escreva já do jeito dela):", edicoes] : []),
    "",
    'PASSO 3 — CORPO E FINAL. 14 módulos de corpo, cada um um atributo real do produto, no formato Atributo: "fala" (a fala começa direto no atributo, 5 a 8 segundos). 6 CTAs curtos e leves que mencionem o "carrinho laranja", diferentes entre si e das frases que ela já recebeu. Nada de fato inventado: o que você não sabe vai em [colchetes].',
    ...(e.formato && ehDeLooks(e.formato.formato)
      ? ["Neste formato, comece pelos módulos de look pedidos no FORMATO (no jeito que ele indica) e complete os 14 com atributos reais."]
      : []),
    ...(temTamanhos(e.nicho) ? ["Os módulos são atributos do produto; NÃO inclua tamanhos (o app adiciona)."] : []),
    "",
    "Responda só com JSON, sem texto em volta:",
    '{"nome":"nome curto do produto","substantivo":"como ela chama o produto na fala, ex: essa regata","angulos":["…"],"contexto":["3 a 4 dicas curtas do que funciona para este produto"],"ganchos":[{"tipo":"nome do tipo do playbook","texto":"fala","headline":"capa","acao":"ação no 1º segundo"}],"modulos":["Atributo: \\"fala\\""],"ctas":["…"]}',
    'Só nos ganchos adaptados de um exemplo acrescente "base" com o número do exemplo; nos outros, não escreva "base".',
  ].join("\n");
}

export function promptCritico(e: { nome: string; angulos: string[]; ganchos: Candidato[]; historico: string[] }): string {
  const lista = e.ganchos.map((g, i) => `[${i}] ${g.tipo} | ${g.texto} | ${g.headline} | ${g.acao}`).join("\n");
  const historico = listaHistorico(e.historico);
  return [
    `Você é a editora-chefe do Staffy. Uma creator brasileira de TikTok Shop vai gravar ganchos para "${e.nome}". Seja exigente: só o que para o scroll merece nota alta.`,
    "",
    "Ângulos do produto:",
    e.angulos.map((a) => `- ${a}`).join("\n") || "- (sem ângulos)",
    "",
    "Dê uma nota de 1 a 10 para cada gancho, pensando em cinco coisas juntas:",
    "1. Para o scroll no 1º segundo (a ação e as primeiras palavras prendem?).",
    "2. É específico DESTE produto (não serviria para qualquer outro).",
    "3. Cria curiosidade ou emoção que faz ficar até o fim.",
    "4. É verdadeiro: nada inventado (preço, desconto, resultado, estoque), sem citar marca, sem promessa de saúde ou corpo.",
    "5. Soa como ela falando com uma amiga, sem clichê.",
    "Gancho que repete ou parafraseia uma frase da lista abaixo leva nota 1.",
    'Você pode afiar a fala ou a headline de um gancho (mais curta, mais concreta) sem mudar o tipo nem a ideia: nesse caso inclua "texto" e/ou "headline" com a versão nova; se não mudar, não inclua.',
    ...(historico ? ["", "Frases que ela já recebeu em outros produtos:", historico] : []),
    "",
    "Ganchos (índice | tipo | fala | headline | ação):",
    lista,
    "",
    'Responda só com JSON, com TODOS os ganchos, do mais forte para o mais fraco: {"ganchos":[{"i":0,"nota":9}]}',
  ].join("\n");
}

export function promptGanchoUnico(e: {
  nome: string;
  nicho: string;
  contexto: string[];
  atuais: string[];
  historico: string[];
  exemplos: Exemplo[];
  edicoes: { antes: string; depois: string }[];
  tiposFaltando: string[];
  /** 28: bloco do formato do roteiro da sessão */
  bloco?: string;
}): string {
  const edicoes = listaEdicoes(e.edicoes);
  return [
    `Você é o redator de ganchos do Staffy. Uma creator brasileira de TikTok Shop (nicho ${e.nicho}) quer mais um gancho para "${e.nome}".`,
    ...(e.contexto.length ? ["", "Contexto do produto:", e.contexto.join("\n")] : []),
    ...(e.bloco ? ["", e.bloco] : []),
    "",
    textoPlaybook(),
    "",
    `Escreva UM gancho de um destes tipos: ${e.tiposFaltando.join(", ")}.`,
    "",
    "Ganchos reais que viralizaram (estrutura; ADAPTE, nunca copie):",
    listaExemplos(e.exemplos) || "(sem exemplos)",
    "",
    "Já estão no roteiro (não repita nem parafraseie, nem a abertura):",
    e.atuais.map((t) => `- ${t}`).join("\n") || "- (nenhum)",
    ...(e.historico.length ? ["", "Ela já recebeu em outros produtos (não repita):", listaHistorico(e.historico)] : []),
    ...(edicoes ? ["", "Como ela edita as sugestões (siga o jeito dela):", edicoes] : []),
    "",
    'Responda só com JSON: {"tipo":"…","texto":"…","headline":"…","acao":"…"}',
  ].join("\n");
}

const texto = z.string().trim();
/** null e ausente valem o mesmo (modelos mandam null em campo vazio). */
const semNulo = <T extends z.ZodTypeAny>(s: T) => z.preprocess((v) => (v === null ? undefined : v), s);
const gancho = z.object({
  tipo: semNulo(texto.default("")),
  texto: texto,
  headline: semNulo(texto.default("")),
  acao: semNulo(texto.default("")),
  base: semNulo(z.number().int().nonnegative().optional()).catch(undefined),
});
const ganchosValidos = z.preprocess((v) => (Array.isArray(v) ? v : []), z.array(z.unknown())).transform((l) =>
  l.flatMap((x) => {
    const r = gancho.safeParse(x);
    return r.success && r.data.texto ? [r.data] : [];
  }),
);
const frases = z.preprocess((v) => (Array.isArray(v) ? v : []), z.array(z.unknown())).transform((l) => l.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean));

export const respostaRedator = z.object({
  nome: semNulo(texto.optional()).catch(undefined),
  substantivo: semNulo(texto.optional()).catch(undefined),
  angulos: frases,
  contexto: semNulo(frases.optional()),
  ganchos: ganchosValidos,
  modulos: frases,
  ctas: frases,
});
export type RespostaRedator = z.infer<typeof respostaRedator>;

/** Texto afiado pelo crítico; vazio, null ou o "(opcional)" do modelo de JSON contam como ausente. */
const textoAfiado = z.preprocess((v) => {
  const t = typeof v === "string" ? v.trim() : "";
  return t && t !== "(opcional)" ? t : undefined;
}, z.string().optional());
const nota = z.object({
  i: z.number().int().nonnegative(),
  nota: z.number(),
  texto: textoAfiado,
  headline: textoAfiado,
});
export const respostaCritico = z.object({
  ganchos: z.array(z.unknown()).transform((l) =>
    l.flatMap((x) => {
      const r = nota.safeParse(x);
      return r.success ? [r.data] : [];
    }),
  ),
});
export type RespostaCritico = z.infer<typeof respostaCritico>;
