/** O PostgREST do Supabase devolve no máximo 1000 linhas por pedido (max_rows): lê página por página. */
export const PAGINA = 1000;

export async function lerTudo<T>(
  buscar: (
    de: number,
    ate: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const tudo: T[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await buscar(de, de + PAGINA - 1);
    if (error) throw new Error("não deu para ler o acervo");
    tudo.push(...(data ?? []));
    if (!data || data.length < PAGINA) return tudo;
  }
}
