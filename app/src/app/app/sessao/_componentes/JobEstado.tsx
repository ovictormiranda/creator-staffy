"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { estadoDoJob, type StatusJob } from "@/lib/jobs/estado";

export interface JobDaSessao {
  status: StatusJob;
  etapa: string | null;
  /** Último sinal de vida do worker (ISO) ou null. */
  sinalEm: string | null;
  agoraIso: string;
}
const ATUALIZAR_MS = 20_000;

/** "Na fila" / "Editando: …" / "Precisa de ajuda"; atualiza a página enquanto a edição anda. */
export function JobEstado({ job }: { job: JobDaSessao }) {
  const router = useRouter();
  const andando = job.status === "na_fila" || job.status === "processando";
  useEffect(() => {
    if (!andando) return;
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), ATUALIZAR_MS);
    return () => clearInterval(t);
  }, [andando, router]);
  const e = estadoDoJob(job, job.sinalEm ? new Date(job.sinalEm) : null, new Date(job.agoraIso));
  if (!e) return null;
  return (
    <div className="prep-job" role="status">
      <b>{e.rotulo}</b>
      {e.detalhe ? <p className="body-sm">{e.detalhe}</p> : null}
    </div>
  );
}
