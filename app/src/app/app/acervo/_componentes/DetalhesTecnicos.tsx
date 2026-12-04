"use client";

import { useState } from "react";
import { Button } from "@/design-system";
import type { BrutoA, JobA, VideoA } from "@/lib/acervo/tipos";
import { Barrados, chamarOperador } from "./Barrados";
import { tamanhoLegivel } from "@/lib/preparacao/brutos";

const PODE_MARCAR = new Set(["na_fila", "precisa_ajuda", "erro"]);

/**
 * Só para o operador: log resumido, vídeos barrados, motivo do "editar de novo" e o plano B do 07c1
 * (baixar os brutos, editar no Mac e marcar como editado).
 */
interface Props {
  job: JobA | null;
  brutos: BrutoA[];
  detalhe: string;
  aoMarcar?: () => void;
  /** 08b: barrados desta edição, e se dá para tentar de novo (erro, ou ajuda sem vídeo na revisão dela) */
  barrados?: VideoA[];
  podeTentar?: boolean;
  aoLiberado?: (id: string) => void;
  aoDescartado?: (id: string) => void;
  aoTentado?: () => void;
}

export function DetalhesTecnicos({ job, brutos, detalhe, aoMarcar, barrados = [], podeTentar = false, aoLiberado, aoDescartado, aoTentado }: Props) {
  const [erro, setErro] = useState("");
  const [marcado, setMarcado] = useState(false);
  async function editado() {
    if (!job) return;
    setErro("");
    const r = await fetch("/api/sessao/editado", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobId: job.id }) }).catch(() => null);
    if (r?.ok) {
      setMarcado(true);
      aoMarcar?.();
    } else setErro("Não consegui marcar agora. Tente de novo.");
  }
  return (
    <details className="acv-tecnico">
      <summary className="caption">Detalhes técnicos</summary>
      {detalhe ? <p className="caption">{detalhe}</p> : null}
      {job?.motivo ? <p className="caption">Editar de novo: “{job.motivo}”</p> : null}
      {job ? <p className="caption">{`Custo de IA: US$ ${job.custoIaUsd.toFixed(2).replace(".", ",")}`}</p> : null}
      {job?.log.length ? (
        <ul className="acv-log">
          {job.log.map((l, i) => (
            <li key={i} className="caption">
              {l}
            </li>
          ))}
        </ul>
      ) : null}
      {job?.barrados.length ? (
        <ul className="acv-log">
          {job.barrados.map((b) => (
            <li key={b.n} className="caption">
              Vídeo {b.n} barrado: {b.motivo}
            </li>
          ))}
        </ul>
      ) : null}
      <ul className="acv-baixar">
        {brutos.map((b) => (
          <li key={b.id}>
            {b.apagado ? (
              <span className="caption">{b.nome} · apagado</span>
            ) : (
              <a className="cs-btn cs-btn-secondary cs-btn-sm" href={`/api/media/bruto/${b.id}?baixar=1`} aria-label={`Baixar ${b.nome}`}>
                Baixar
              </a>
            )}
            <span className="body-sm">
              {b.nome} · {tamanhoLegivel(b.tamanho)}
            </span>
          </li>
        ))}
      </ul>
      <Barrados videos={barrados} aoLiberado={(id) => aoLiberado?.(id)} aoDescartado={(id) => aoDescartado?.(id)} />
      {job && podeTentar ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            void chamarOperador("tentar", { jobId: job.id }).then((ok) => (ok ? aoTentado?.() : setErro("Não consegui recolocar na fila. Tente de novo.")))
          }
        >
          Tentar de novo
        </Button>
      ) : null}
      {job && PODE_MARCAR.has(job.status) && !marcado ? (
        <Button size="sm" variant="primary" onClick={() => void editado()}>
          Marcar como editado
        </Button>
      ) : null}
      {erro ? (
        <p className="prep-aviso" role="alert">
          {erro}
        </p>
      ) : null}
    </details>
  );
}
