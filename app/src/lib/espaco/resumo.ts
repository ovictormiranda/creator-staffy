import type { DepsEspaco } from "./rotas";

/**
 * Uso do espaço para o card do Mais. Qualquer falha (variável faltando, consulta com erro, limite inválido) vira
 * null e o card some: o Mais tem Sair e a troca de creator e não pode cair por causa dele.
 */
export async function resumoEspaco(montar: () => Pick<DepsEspaco, "usado" | "limiteBytes">): Promise<{ usadoBytes: number; limiteBytes: number } | null> {
  try {
    const deps = montar();
    if (!Number.isFinite(deps.limiteBytes) || deps.limiteBytes <= 0) return null;
    return { usadoBytes: await deps.usado(), limiteBytes: deps.limiteBytes };
  } catch {
    return null;
  }
}
