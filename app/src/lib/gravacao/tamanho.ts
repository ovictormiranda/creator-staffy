// 10: tamanho do texto do roteiro na gravação (lupas), guardado no aparelho.
export const ESCALAS = [0.9, 1, 1.15, 1.3, 1.5, 1.75] as const;
export const TAMANHO_PADRAO = 1;
const CHAVE = "cs-bloco-tam";

export function lerTamanho(): number {
  try {
    const t = localStorage.getItem(CHAVE);
    const i = t === null || t === "" ? NaN : Number(t);
    return Number.isInteger(i) && i >= 0 && i < ESCALAS.length ? i : TAMANHO_PADRAO;
  } catch {
    return TAMANHO_PADRAO;
  }
}

export function guardarTamanho(i: number): void {
  try {
    localStorage.setItem(CHAVE, String(i));
  } catch {
    // sem armazenamento: vale só nesta vez
  }
}
