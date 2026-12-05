import type { ItemJson } from "@/lib/agenda/json";

/** Rótulo do link de uma sessão pela etapa: longo (ficha, card) e curto (lista do "Seu dia"). */
export function rotuloDaEtapa(
  status: string | null | undefined,
  podeEditar: boolean,
): { rotulo: string; curto: string } {
  if (!podeEditar) return { rotulo: "Ver a sessão", curto: "Ver" };
  if (status === "gravando")
    return { rotulo: "Continuar a gravação", curto: "Gravando" };
  if (status === "bruto") return { rotulo: "Enviar o bruto", curto: "Enviar" };
  if (status === "preparando" || status === "pronto" || !status)
    return { rotulo: "Continuar curadoria", curto: "Continuar" };
  return { rotulo: "Ver a sessão", curto: "Ver" };
}

/** Link da sessão de uma gravação da agenda: a sessão ligada (pela etapa) ou preparar uma nova. */
export function linkPreparacao(
  i: Pick<
    ItemJson,
    "tipo" | "sessaoId" | "origem" | "serieId" | "inicioOriginal" | "produtoId"
  > & { sessaoStatus?: string | null },
  podeEditar: boolean,
): { href: string; rotulo: string; curto: string } | null {
  if (i.tipo !== "gravacao") return null;
  if (i.sessaoId)
    return {
      href: `/app/sessao/${i.sessaoId}`,
      ...rotuloDaEtapa(i.sessaoStatus, podeEditar),
    };
  if (
    !podeEditar ||
    i.origem !== "compromisso" ||
    !i.serieId ||
    !i.produtoId ||
    !i.inicioOriginal
  )
    return null;
  return {
    href: `/app/sessao/nova?compromisso=${i.serieId}&inicio=${encodeURIComponent(i.inicioOriginal)}&produto=${i.produtoId}`,
    rotulo: "Iniciar curadoria",
    curto: "Iniciar",
  };
}
