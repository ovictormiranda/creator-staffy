"use client";

import { useRouter } from "next/navigation";
import { DetalhesTecnicos } from "@/app/app/acervo/_componentes/DetalhesTecnicos";
import { JobEstado, type JobDaSessao } from "./JobEstado";
import type { DetalhesDaSessao } from "./Mandado";

/**
 * 12: a edição mais nova da sessão, ainda sem vídeo (na fila, editando, precisa de ajuda ou erro), num bloco próprio
 * acima da revisão da edição anterior — uma não esconde a outra.
 */
export function EdicaoNova({ job, numero, detalhes = null }: { job: JobDaSessao; numero: number; detalhes?: DetalhesDaSessao | null }) {
  const router = useRouter();
  const titulo = `Edição ${numero}${job.nivel === "pro_max" ? " · PRO MAX" : ""}`;
  return (
    <section className="prep-concluida edicao-nova" role="region" aria-label={titulo}>
      <h2 className="h3">{titulo}</h2>
      <JobEstado job={job} />
      {detalhes ? (
        <DetalhesTecnicos
          job={detalhes.job}
          brutos={detalhes.brutos}
          detalhe={detalhes.detalhe}
          barrados={detalhes.barrados ?? []}
          podeTentar={(job.status === "erro" || job.status === "precisa_ajuda") && !job.prontos}
          aoMarcar={() => router.refresh()}
          aoLiberado={() => router.refresh()}
          aoDescartado={() => router.refresh()}
          aoTentado={() => router.refresh()}
        />
      ) : null}
    </section>
  );
}
