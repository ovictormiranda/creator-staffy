"use client";

import { useRouter } from "next/navigation";
import { DetalhesTecnicos } from "@/app/app/acervo/_componentes/DetalhesTecnicos";
import { JobEstado, type JobDaSessao } from "./JobEstado";
import type { DetalhesDaSessao } from "./Mandado";

type Parada = { id: string; numero: number; status: string; nivel: string };

/**
 * 13: um bloco por pedido sem vídeo. O mais novo andando (`job`) leva o estado ao vivo e os detalhes; os outros
 * (ex.: um PRO MAX que parou antes de uma edição mais nova) mostram só o estado — continuam visíveis para comparar.
 */
export function BlocosSemVideo({ job, paradas, edicoes, detalhes }: { job: JobDaSessao | null; paradas: Parada[]; edicoes: number; detalhes: DetalhesDaSessao | null }) {
  const maisNova = job ? [...paradas].sort((a, b) => b.numero - a.numero)[0] : undefined;
  const outras = paradas.filter((p) => p !== maisNova);
  return (
    <>
      {job ? <EdicaoNova job={job} numero={maisNova?.numero ?? edicoes + (job.prontos ? 0 : 1)} detalhes={detalhes} /> : null}
      {outras.map((p) => (
        <EdicaoNova key={p.id} numero={p.numero} job={{ status: p.status, nivel: p.nivel === "pro_max" ? "pro_max" : "pro", etapa: null, prontos: 0, sinalEm: null, agoraIso: new Date().toISOString() }} />
      ))}
    </>
  );
}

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
