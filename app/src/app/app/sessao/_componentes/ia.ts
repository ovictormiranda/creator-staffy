import type { ItemGancho, ItemTexto } from "@/lib/preparacao/tipos";

export const MSG_LIMITE = "Você usou as 30 sugestões desta hora. Tente de novo em alguns minutos.";
export const MSG_FALHA = "Não consegui gerar agora.";

/** Pede um item à ✨ IA do servidor. Lança Error com a mensagem para a tela. */
export async function pedirItem(tipo: "gancho" | "modulo" | "cta", sessaoId: string): Promise<ItemGancho | ItemTexto> {
  let r: Response;
  try {
    r = await fetch(`/api/ia/${tipo}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sessaoId }) });
  } catch {
    throw new Error(MSG_FALHA);
  }
  if (r.status === 429) throw new Error(MSG_LIMITE);
  if (!r.ok) throw new Error(MSG_FALHA);
  return ((await r.json()) as { item: ItemGancho | ItemTexto }).item;
}
