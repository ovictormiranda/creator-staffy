/** Frase comparável: minúsculas, sem acento, espaços colapsados (o mesmo que privado.normalizar_frase no banco). */
export function normalizarFrase(t: string): string {
  return (t ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
