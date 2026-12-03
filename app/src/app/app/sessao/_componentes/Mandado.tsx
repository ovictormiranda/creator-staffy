"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/design-system";
import { tempoGravacao } from "@/lib/preparacao/acoes";
import { listarBrutos, tamanhoLegivel } from "@/lib/preparacao/brutos";
import type { BrutoDaSessao } from "@/lib/preparacao/rotas";
import type { Sessao } from "@/lib/preparacao/tipos";
import { mmss } from "./formato";
import { JobEstado, type JobDaSessao } from "./JobEstado";
import { DetalhesTecnicos } from "@/app/app/acervo/_componentes/DetalhesTecnicos";
import type { BrutoA, JobA, VideoA } from "@/lib/acervo/tipos";

export interface DetalhesDaSessao {
  job: JobA | null;
  brutos: BrutoA[];
  detalhe: string;
  /** 08b: barrados da edição atual */
  barrados?: VideoA[];
}

/** Depois de mandar para edição: resumo e "Adicionar outro arquivo" enquanto o pedido está na fila. */
export function Mandado({ sessao, podeEditar, aoAdicionar, job = null, detalhes = null }: { sessao: Sessao; podeEditar: boolean; aoAdicionar(): void; job?: JobDaSessao | null; detalhes?: DetalhesDaSessao | null }) {
  const router = useRouter();
  const [brutos, setBrutos] = useState<BrutoDaSessao[] | null>(null);
  useEffect(() => {
    listarBrutos(sessao.id)
      .then(setBrutos)
      .catch(() => setBrutos([]));
  }, [sessao.id]);
  const enviados = (brutos ?? []).filter((b) => b.status === "enviado");
  const total = enviados.reduce((s, b) => s + b.tamanho, 0);
  const rec = tempoGravacao(sessao, typeof sessao.rec_fim === "number" ? sessao.rec_fim : 0);
  return (
    <section className="prep-concluida">
      <h2 className="h2">Mandado para edição</h2>
      {brutos ? (
        <p className="body">
          {enviados.length} {enviados.length === 1 ? "arquivo" : "arquivos"} · {tamanhoLegivel(total)}
          {rec ? ` · gravação ${mmss(rec)}` : ""}
        </p>
      ) : null}
      {job ? <JobEstado job={job} /> : null}
      {detalhes ? (
        <DetalhesTecnicos
          job={detalhes.job}
          brutos={detalhes.brutos}
          detalhe={detalhes.detalhe}
          barrados={detalhes.barrados ?? []}
          podeTentar={!!job && (job.status === "erro" || job.status === "precisa_ajuda") && !job.prontos}
          aoMarcar={() => router.refresh()}
          aoLiberado={() => router.refresh()}
          aoDescartado={() => router.refresh()}
          aoTentado={() => router.refresh()}
        />
      ) : null}
      <p className="body">Os vídeos aparecem aqui quando ficarem prontos, e você recebe um aviso no iPhone.</p>
      {podeEditar && sessao.status === "gravado" && !(job && (job.status === "na_fila" || job.status === "processando")) ? (
        <Button size="auto" variant="secondary" onClick={aoAdicionar}>
          Adicionar outro arquivo
        </Button>
      ) : null}
    </section>
  );
}
