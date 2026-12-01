import type pg from "pg";
import { lit } from "./sql.ts";
import { TABELAS, type Tabela } from "./transformar.ts";

export interface LinhaRelatorio {
  tabela: string;
  total: number;
  ativos: number;
  excluidos: number;
}

/** SQL que devolve, por tabela, total, ativos e excluídos da creator (referências: as globais). */
export function consultaRelatorio(handle: string): string {
  const alvo = `(SELECT id FROM public.creators WHERE handle = ${lit(handle)})`;
  return TABELAS.map((t) => {
    const filtro = t === "referencias" ? "creator_id IS NULL" : `creator_id = ${alvo}`;
    const excluidos = t === "eventos" ? "0" : "count(*) FILTER (WHERE deleted_at IS NOT NULL)";
    // dna_docs guarda versões: "ativos" = quantos documentos (tipos) existem, não quantas versões.
    const ativos = t === "dna_docs" ? "count(DISTINCT tipo) FILTER (WHERE deleted_at IS NULL)" : `count(*) - ${excluidos}`;
    return `SELECT '${t}' AS tabela, count(*)::int AS total, (${ativos})::int AS ativos, (${excluidos})::int AS excluidos FROM public.${t} WHERE ${filtro}`;
  }).join("\nUNION ALL\n");
}

export async function lerRelatorio(db: pg.Client, handle: string): Promise<LinhaRelatorio[]> {
  return (await db.query(consultaRelatorio(handle))).rows as LinhaRelatorio[];
}

/** Esperado (do gerador) × banco: diferença em qualquer tabela reprova. */
export function compararRelatorio(esperado: Record<Tabela, number>, obtido: { tabela: string; ativos: number }[]): { ok: boolean; diferencas: string[] } {
  const diferencas: string[] = [];
  for (const t of TABELAS) {
    const linha = obtido.find((o) => o.tabela === t);
    if (!linha) diferencas.push(`${t}: não veio no relatório`);
    // eventos é histórico: edições de itens que sumiram continuam; o banco tem de ter pelo menos as do backup.
    else if (t === "eventos" ? linha.ativos < esperado[t] : linha.ativos !== esperado[t])
      diferencas.push(`${t}: esperado ${t === "eventos" ? "pelo menos " : ""}${esperado[t]}, no banco ${linha.ativos}`);
  }
  return { ok: diferencas.length === 0, diferencas };
}
