import { timingSafeEqual } from "node:crypto";
import type { Logger } from "pino";

export const DIAS_NA_LIXEIRA = 30;

export interface DepsLimpeza {
  candidatos(
    antes: Date,
  ): Promise<{ tabela: string; id: string; chaves: string[] }[]>;
  apagar(chave: string): Promise<void>;
  marcar(tabela: string, id: string): Promise<void>;
  log: Pick<Logger, "info" | "warn" | "error">;
}

/**
 * Apaga do R2 os arquivos de itens que estão na lixeira há mais de 30 dias (o item ou a sessão dele).
 * Só marca o item depois de apagar todas as chaves; uma falha não para os outros e é tentada de novo amanhã.
 */
export async function limparLixeira(
  deps: DepsLimpeza,
  agora: Date,
): Promise<{ apagados: number; falhas: number }> {
  const antes = new Date(
    agora.getTime() - DIAS_NA_LIXEIRA * 24 * 60 * 60 * 1000,
  );
  let apagados = 0;
  let falhas = 0;
  for (const item of await deps.candidatos(antes)) {
    try {
      for (const chave of item.chaves) await deps.apagar(chave);
      await deps.marcar(item.tabela, item.id);
      apagados++;
    } catch (e) {
      falhas++;
      deps.log.error({
        evento: "lixeira_falha",
        tabela: item.tabela,
        id: item.id,
        tipo: e instanceof Error ? e.name : typeof e,
      });
    }
  }
  deps.log.info({ evento: "lixeira_limpa", apagados, falhas });
  return { apagados, falhas };
}

/** O Vercel Cron manda "Authorization: Bearer <CRON_SECRET>". Comparação em tempo constante. */
export function autorizadoPeloCron(req: Request, segredo: string): boolean {
  if (!segredo) return false;
  const recebido = Buffer.from(req.headers.get("authorization") ?? "");
  const esperado = Buffer.from(`Bearer ${segredo}`);
  return (
    recebido.length === esperado.length && timingSafeEqual(recebido, esperado)
  );
}
