// Jeito de gravar escolhido em cada aparelho (07c2): o iPhone pode gravar pelo app enquanto o iPad
// continua com o roteiro para consultar. Fica na aba (sessionStorage), por sessão.
import { jeitosDeGravar } from "@/lib/aparelho/capacidades";
import { aoVivo } from "@/lib/aparelho/medir";
import type { Jeito } from "@/lib/aparelho/tipos";
import { suportaGuarda } from "./guarda";

const EVENTO = "cs-jeito";
const chave = (sid: string) => `cs-jeito:${sid}`;

export function lerJeito(sid: string): 1 | 3 | null {
  try {
    const v = sessionStorage.getItem(chave(sid));
    return v === "1" ? 1 : v === "3" ? 3 : null;
  } catch {
    return null;
  }
}

export function guardarJeito(sid: string, j: 1 | 3): void {
  try {
    sessionStorage.setItem(chave(sid), String(j));
  } catch {
    // sem armazenamento: vale até recarregar
  }
  window.dispatchEvent(new Event(EVENTO));
}

export function assinarJeito(o: () => void): () => void {
  window.addEventListener(EVENTO, o);
  return () => window.removeEventListener(EVENTO, o);
}

/** Jeitos que este aparelho aguenta agora (o 2, janelinha, foi cancelado com o 07c3). */
export function jeitosDisponiveis(): Jeito[] {
  const v = aoVivo();
  return jeitosDeGravar(
    { ...v, janela: false, armazenamento: v.armazenamento && suportaGuarda() },
    null,
  );
}
