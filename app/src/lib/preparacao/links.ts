import type { ItemJson } from "@/lib/agenda/json";

/** Link da preparação de uma gravação da agenda: continuar a sessão ligada ou preparar uma nova. */
export function linkPreparacao(i: Pick<ItemJson, "tipo" | "sessaoId" | "origem" | "serieId" | "inicioOriginal" | "produtoId">, podeEditar: boolean): { href: string; rotulo: string } | null {
  if (i.tipo !== "gravacao") return null;
  if (i.sessaoId) return { href: `/app/sessao/${i.sessaoId}`, rotulo: podeEditar ? "Continuar a preparação" : "Ver a preparação" };
  if (!podeEditar || i.origem !== "compromisso" || !i.serieId || !i.produtoId || !i.inicioOriginal) return null;
  return { href: `/app/sessao/nova?compromisso=${i.serieId}&inicio=${encodeURIComponent(i.inicioOriginal)}&produto=${i.produtoId}`, rotulo: "Preparar" };
}
