"use client";

import type { Nivel } from "@/lib/edicao/niveis";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { progressoDoJob, type JobProgresso } from "@/lib/jobs/estado";

export interface JobDaSessao extends JobProgresso {
  /** 08c: nível do pedido (só PRO MAX ganha rótulo) */
  nivel?: Nivel;
  /** Último sinal de vida do worker (ISO) ou null. */
  sinalEm: string | null;
  agoraIso: string;
}
const ATUALIZAR_MS = 10_000;

/**
 * Barra de progresso da edição automática (08a). Minimizada mostra só a porcentagem; tocando, abre as etapas.
 * Na fila e "precisa de ajuda" mostram a frase do que está acontecendo — e que não precisa enviar de novo.
 */
export function JobEstado({ job }: { job: JobDaSessao }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const andando = job.status === "na_fila" || job.status === "processando";
  useEffect(() => {
    if (!andando) return;
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), ATUALIZAR_MS);
    return () => clearInterval(t);
  }, [andando, router]);
  const v = progressoDoJob(job, job.sinalEm ? new Date(job.sinalEm) : null, new Date(job.agoraIso));
  if (!v) return null;
  const max = job.nivel === "pro_max" ? <span className="caption prog-nivel">PRO MAX</span> : null;

  if (v.pct === null) {
    return (
      <div className={`prog prog-${v.tom}`} role="status">
        <b>{v.titulo}</b>
        {max}
        {v.linhas.map((l) => (
          <p key={l} className="body-sm">
            {l}
          </p>
        ))}
      </div>
    );
  }
  return (
    <div className="prog" role="status">
      <button type="button" className="prog-topo" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
        <b>{v.titulo}</b>
        {max}
        <span className="prog-pct">{v.pct}%</span>
        <span className="prog-seta" aria-hidden="true">
          {aberto ? "▴" : "▾"}
        </span>
      </button>
      <div className="prog-barra" role="progressbar" aria-valuenow={v.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso da edição">
        <span style={{ width: `${v.pct}%` }} />
      </div>
      {aberto ? (
        <div className="prog-detalhes">
          <ol className="prog-etapas">
            {v.etapas.map((e) => (
              <li key={e.rotulo} className={`prog-${e.estado}`}>
                <span aria-hidden="true">{e.estado === "feita" ? "✓" : e.estado === "atual" ? "●" : "○"}</span> {e.rotulo}
                {e.detalhe ? <span className="caption"> · {e.detalhe}</span> : null}
              </li>
            ))}
          </ol>
          {v.decorridoMin !== undefined ? <p className="caption">Editando há {v.decorridoMin} min</p> : null}
          {v.linhas.map((l) => (
            <p key={l} className="body-sm">
              {l}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
