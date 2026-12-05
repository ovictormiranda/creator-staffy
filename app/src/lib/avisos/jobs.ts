// Avisos da edição automática (08a): "vídeos prontos" para a dona, "precisa de ajuda" para o operador.
// Saem pelo mesmo disparo de cada minuto (pg_cron → /api/avisos/disparar); o worker só registra no banco.
import type { Logger } from "pino";
import type { Inscricao, Mensagem } from "./disparo";

export interface AvisoJob {
  job_id: string;
  tipo: string;
  sessao_id: string;
  creator_id: string;
  produto: string;
  n_videos: number;
  motivo: string | null;
  destinatarios: string[];
}
export interface DepsAvisoJob {
  pendentes(): Promise<AvisoJob[]>;
  /** true só na primeira vez (o aviso sai uma vez). */
  marcar(jobId: string): Promise<boolean>;
  inscricoes(userId: string): Promise<Inscricao[]>;
  enviar(i: Inscricao, m: Mensagem): Promise<number>;
  desativar(endpoint: string): Promise<void>;
  log: Pick<Logger, "info" | "warn" | "error">;
}

export function mensagemDoJob(a: AvisoJob): Mensagem {
  if (a.tipo === "pronto") {
    return {
      titulo: "Seus vídeos estão prontos",
      corpo: `${a.n_videos} ${a.n_videos === 1 ? "vídeo" : "vídeos"} de ${a.produto} esperando a sua revisão`,
      url: `/app/sessao/${a.sessao_id}`,
    };
  }
  return {
    titulo: "Sessão precisa de ajuda",
    corpo: `${a.produto}: ${a.motivo || "a edição automática parou"}`,
    url: "/app/acervo?parte=brutos&filtro=ajuda",
  };
}

export async function dispararJobs(
  deps: DepsAvisoJob,
): Promise<{ avisos: number; enviados: number }> {
  let avisos = 0;
  let enviados = 0;
  for (const a of await deps.pendentes()) {
    if (!(await deps.marcar(a.job_id))) continue;
    avisos++;
    const m = mensagemDoJob(a);
    for (const u of a.destinatarios) {
      for (const i of await deps.inscricoes(u)) {
        try {
          const r = await deps.enviar(i, m);
          if (r === 404 || r === 410) await deps.desativar(i.endpoint);
          else if (r >= 200 && r < 300) enviados++;
        } catch {
          deps.log.warn({ evento: "aviso_job_falhou" });
        }
      }
    }
  }
  if (avisos) deps.log.info({ evento: "avisos_job", avisos, enviados });
  return { avisos, enviados };
}
