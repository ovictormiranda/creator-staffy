// 16: alertas do prazo das amostras (14 dias do TikTok): faltando 5 e 3 dias e no último dia, a partir das 10h de
// Brasília. Saem pelo disparo de cada minuto (pg_cron → /api/avisos/disparar); o banco diz o que é devido.
import type { Logger } from "pino";
import type { Inscricao, Mensagem } from "./disparo";

export interface AvisoAmostra {
  amostra_id: string;
  produto_id: string;
  produto: string;
  marco: number;
  vence_em: string;
  destinatarios: string[];
}
export interface DepsAvisoAmostra {
  pendentes(): Promise<AvisoAmostra[]>;
  /** true só na primeira vez (cada marco sai uma vez). */
  marcar(amostraId: string, marco: number): Promise<boolean>;
  inscricoes(userId: string): Promise<Inscricao[]>;
  enviar(i: Inscricao, m: Mensagem): Promise<number>;
  desativar(endpoint: string): Promise<void>;
  log: Pick<Logger, "info" | "warn" | "error">;
}

export function mensagemDaAmostra(a: { produto: string; produtoId: string; marco: number; venceEm: string }): Mensagem {
  const url = `/app/produtos/${a.produtoId}`;
  if (a.marco === 0) return { titulo: `Último dia: ${a.produto}`, corpo: "Hoje é o último dia para o vídeo ou a live.", url };
  const dia = `${a.venceEm.slice(8, 10)}/${a.venceEm.slice(5, 7)}`;
  return { titulo: `Faltam ${a.marco} dias: ${a.produto}`, corpo: `Poste o vídeo ou faça a live até ${dia}.`, url };
}

export async function dispararAmostras(deps: DepsAvisoAmostra): Promise<{ avisos: number; enviados: number }> {
  let avisos = 0;
  let enviados = 0;
  for (const a of await deps.pendentes()) {
    if (!(await deps.marcar(a.amostra_id, a.marco))) continue;
    avisos++;
    const m = mensagemDaAmostra({ produto: a.produto, produtoId: a.produto_id, marco: a.marco, venceEm: a.vence_em });
    for (const u of a.destinatarios) {
      for (const i of await deps.inscricoes(u)) {
        try {
          const r = await deps.enviar(i, m);
          if (r === 404 || r === 410) await deps.desativar(i.endpoint);
          else if (r >= 200 && r < 300) enviados++;
        } catch {
          deps.log.warn({ evento: "aviso_amostra_falhou" });
        }
      }
    }
  }
  if (avisos) deps.log.info({ evento: "avisos_amostra", avisos, enviados });
  return { avisos, enviados };
}
