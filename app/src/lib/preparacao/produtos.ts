// Produto novo: nichos, parecidos pelo nome e slug (sem dependências de servidor, usado também na tela).

export const NICHOS = [
  "Moda",
  "Beleza",
  "Fitness",
  "Casa",
  "Livros",
  "Outro",
] as const;

/** Módulo de tamanhos obrigatório só em roupa (09). */
export const temTamanhos = (nicho: string) =>
  nicho === "Moda" || nicho === "Fitness";

const LETRA: Record<string, string> = { Moda: "M", Beleza: "B", Fitness: "F" };
/** Letra do nicho no banco de ganchos; nicho sem banco próprio usa os de Moda como estrutura (spec 09). */
export const letraDoNicho = (nicho: string) => LETRA[nicho] ?? "M";

const semAcento = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const PARAR = new Set([
  "com",
  "sem",
  "para",
  "pra",
  "dos",
  "das",
  "que",
  "kit",
  "feminina",
  "feminino",
]);
const palavras = (t: string) =>
  new Set(
    semAcento(t)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !PARAR.has(w)),
  );

/** Candidatos ordenados pelo nome mais parecido (candidatosSimilares do protótipo). */
export function parecidos<T extends { nome: string }>(
  nome: string,
  candidatos: T[],
): (T & { parecido: boolean })[] {
  const ws = palavras(nome);
  return candidatos
    .map((c) => {
      let sc = 0;
      for (const w of palavras(c.nome)) if (ws.has(w)) sc++;
      return { c, sc };
    })
    .sort((a, b) => b.sc - a.sc || a.c.nome.localeCompare(b.c.nome))
    .map(({ c, sc }) => ({ ...c, parecido: sc > 0 }));
}

export function slugUnico(nome: string, existentes: Set<string>): string {
  const base =
    semAcento(nome)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "produto";
  if (!existentes.has(base)) return base;
  let n = 2;
  while (existentes.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}
