// Gravações programadas no protótipo (tabela agenda, itens por dia, sem horário). Só leitura no app novo.
export const STATUS_FEITO = [
  "bruto",
  "gravado",
  "validando",
  "validado",
] as const;
export const sessaoFeita = (status: string | undefined) =>
  !!status && (STATUS_FEITO as readonly string[]).includes(status);

export interface ItemLegado {
  id: string;
  dia: string;
  nome: string;
  produtoId: string | null;
  sessaoIds: string[];
}

type Bruto = {
  id?: unknown;
  pid?: unknown;
  nome?: unknown;
  removido?: unknown;
  sessoes?: unknown;
};

/** Itens ativos, com o produto e as sessões traduzidos dos ids do protótipo para os do banco. */
export function itensLegado(
  dias: { dia: string; itens: unknown }[],
  produtoPorLegado: Map<string, string>,
  sessaoPorLegado: Map<string, string>,
): ItemLegado[] {
  return dias.flatMap(({ dia, itens }) =>
    (Array.isArray(itens) ? (itens as Bruto[]) : [])
      .filter((i) => i && !i.removido)
      .map((i) => ({
        id: String(i.id ?? `${dia}-${String(i.pid)}`),
        dia,
        nome: typeof i.nome === "string" && i.nome.trim() ? i.nome : "Gravação",
        produtoId: produtoPorLegado.get(String(i.pid)) ?? null,
        sessaoIds: (Array.isArray(i.sessoes) ? i.sessoes : [])
          .map((s) => sessaoPorLegado.get(String(s)))
          .filter((s): s is string => !!s),
      })),
  );
}
