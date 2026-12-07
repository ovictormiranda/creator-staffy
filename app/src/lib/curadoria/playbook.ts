// 18: o que funciona em gancho de TikTok Shop, da análise de 494 vídeos de 13 creators de referência (23–24/11/2026,
// creatoros/curadoria/inspiracoes). Ensina estrutura e ritmo; quem escreve os ganchos é o Claude, para cada produto.
import { normalizarFrase } from "./texto";

export const TIPOS = [
  { nome: "Resposta a comentário", mediana: 3_100_000, formula: 'Um comentário real ou plausível na tela ("qual tamanho você usa?") e a resposta mostrando o produto.' },
  { nome: "Comparação/dupe", mediana: 1_574_000, formula: '"Uma custa X, essa custa Y" ou "parece de loja cara" — sem citar marca nenhuma.' },
  { nome: "Identidade/estilo", mediana: 1_500_000, formula: '"A peça oficial de quem…", "mulheres que…": quem usa isso e como quer ser vista.' },
  { nome: "Unboxing/teste", mediana: 1_458_650, formula: '"Será que funciona?" e abrir ou testar na hora, na frente da câmera.' },
  { nome: "Storytelling/cena", mediana: 1_094_250, formula: 'Uma cena curta com alguém ("minha amiga veio aqui em casa e…") que termina no produto.' },
  { nome: "Dor/corpo específico", mediana: 1_091_900, formula: 'Uma dor nomeada ("pra quem é baixinha", "pochete marcando") e a prova no corpo dela.' },
  { nome: "Hype/viral/estoque", mediana: 983_350, formula: '"Finalmente entendi o hype…" com o detalhe que explica o hype (sem inventar estoque).' },
  { nome: "Demonstração/desejo", mediana: 833_300, formula: "O efeito desejado aparece no 1º segundo (caimento, brilho, textura) e a fala aponta para ele." },
  { nome: "Âncora/choque de preço", mediana: 776_850, formula: 'Preço com ironia ou emoção ("meus sentimentos pra quem pagou mais"); valor desconhecido vai em R$[X].' },
  { nome: "Achado/descoberta", mediana: 701_200, formula: '"Olha o que eu achei…" com um detalhe concreto e visível do produto.' },
  { nome: "Quebra de objeção", mediana: 663_800, formula: '"Achei que ia marcar / que era caro / que era fino… olha" e a prova.' },
] as const;

export const CLICHES = [
  "Gente,",
  "Você precisa ver isso",
  "Olha que lindo",
  "Simplesmente apaixonada",
  "Melhor compra da vida",
  "Vem comigo",
  "Não vai acreditar",
] as const;

const chave = (t: string) => normalizarFrase(t).replace(/\s*\/\s*/g, "/");
const VAZIAS = new Set(["de", "com", "pra", "para", "que"]);
const palavrasDe = (t: string) => chave(t).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !VAZIAS.has(w));

/** Tipo do playbook para a grafia que a IA (ou a planilha) usou ("Dupe", "Preço", "ancora de preço"…); desconhecido volta aparado. */
export function tipoDoPlaybook(t: string): string {
  const k = chave(t);
  const p = palavrasDe(t)[0];
  const achado =
    TIPOS.find((x) => chave(x.nome) === k) ??
    TIPOS.find((x) => p && palavrasDe(x.nome)[0] === p) ??
    TIPOS.find((x) => p && palavrasDe(x.nome).includes(p));
  return achado ? achado.nome : t.trim();
}

/** O playbook em texto, para o prompt. */
export function textoPlaybook(): string {
  const tipos = TIPOS.map((t, i) => `${i + 1}. ${t.nome} (mediana ${t.mediana.toLocaleString("pt-BR")} views): ${t.formula}`).join("\n");
  return [
    "TIPOS DE GANCHO QUE VIRALIZAM NO TIKTOK SHOP BRASIL (do mais forte para o mais comum):",
    tipos,
    "",
    "REGRAS DE UM GANCHO:",
    "- Fala de até ~20 palavras (3 a 6 segundos), português falado, conversa de amiga, com o produto na fala.",
    "- Ação de câmera no 1º segundo: o que ela faz enquanto fala.",
    "- Headline de capa com até 8 palavras que COMPLEMENTA a fala (não repete); pode ter uma palavra-chave em CAIXA ALTA.",
    "- Uma ideia por gancho, específica: número, detalhe que se vê na foto, dor com nome. Nada genérico.",
    "- Nunca invente fato: preço, desconto, resultado no corpo, estoque, depoimento. O que você não sabe vai em [colchetes] para ela preencher.",
    "- Não cite outras marcas nem prometa resultado de saúde ou de corpo. Sem emoji na fala.",
    "- Proibido abrir ou apoiar o gancho nestes clichês: " + CLICHES.map((c) => `"${c}"`).join(", ") + ".",
  ].join("\n");
}
