const PADRAO = "/app";

const ehInterno = (caminho: string) =>
  caminho.startsWith("/") &&
  !caminho.startsWith("//") &&
  !caminho.startsWith("/\\") &&
  !/[\u0000-\u001f]/.test(caminho);

/**
 * Para onde ir depois do login. Só aceita caminho do próprio site (nada de "//outro.com" nem "/\outro.com",
 * nem disfarçados com %2F/%5C); qualquer outra coisa vira /app.
 */
export function caminhoDeVolta(valor: string | null | undefined): string {
  if (!valor) return PADRAO;
  let decodificado: string;
  try {
    decodificado = decodeURIComponent(valor);
  } catch {
    return PADRAO;
  }
  return ehInterno(valor) && ehInterno(decodificado) ? valor : PADRAO;
}
