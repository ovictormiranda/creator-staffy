import { resumo } from "./capacidades";
import { esquemaResultado } from "./esquema";
import type { Resultado } from "./tipos";

export interface TesteListado {
  pessoa: string;
  aparelho: string;
  aparelhoId: string;
  criadoEm: string;
  selos: string[];
  resultado: Resultado;
}

export interface LinhaTeste {
  user_id: string;
  aparelho_id: string;
  aparelho: string;
  criado_em: string;
  resultado: unknown;
}

/** Vale o teste mais recente de cada pessoa em cada aparelho; os mais novos primeiro. */
export function maisRecentes(
  linhas: LinhaTeste[],
  nomeDe: (userId: string) => string,
): TesteListado[] {
  const vistos = new Map<string, LinhaTeste>();
  for (const l of linhas) {
    // inserida por fora do app (direto na API): fora do formato, não entra na lista
    if (!esquemaResultado.safeParse(l.resultado).success) continue;
    const k = `${l.user_id}|${l.aparelho_id}`;
    const atual = vistos.get(k);
    if (!atual || l.criado_em > atual.criado_em) vistos.set(k, l);
  }
  return [...vistos.values()]
    .sort((a, b) => (a.criado_em < b.criado_em ? 1 : -1))
    .map((l) => {
      const resultado = l.resultado as Resultado;
      return {
        pessoa: nomeDe(l.user_id),
        aparelho: l.aparelho,
        aparelhoId: l.aparelho_id,
        criadoEm: l.criado_em,
        selos: resumo(resultado),
        resultado,
      };
    });
}
