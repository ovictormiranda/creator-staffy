"use client";

import { useState } from "react";
import { ActionBar } from "@/design-system";
import type { VideoRev } from "@/lib/revisao/regras";

interface Props {
  videoId: string;
  status: VideoRev["status"];
  aoRevisar(status: VideoRev["status"], motivo?: string): void;
  aoAviso(texto: string): void;
}

/** Barra fixa embaixo: Reprovar · Aprovar (principal por último); motivo obrigatório; Voltar para pendente. */
export function Decisao({ videoId, status, aoRevisar, aoAviso }: Props) {
  const [reprovando, setReprovando] = useState(false);
  const [motivo, setMotivo] = useState("");
  if (reprovando) {
    return (
      <div className="rev-campo rev-motivo">
        <label htmlFor={`motivo-${videoId}`}>
          <b>Motivo da reprovação</b> (obrigatório)
        </label>
        <textarea
          id={`motivo-${videoId}`}
          aria-label="Motivo da reprovação"
          rows={3}
          maxLength={500}
          value={motivo}
          placeholder="Ex.: áudio fora de sincronia; corte comeu uma palavra; módulo repetido…"
          onChange={(e) => setMotivo(e.target.value)}
          autoFocus
        />
        <div className="rev-acoes">
          <button
            type="button"
            className="cs-btn cs-btn-primary"
            onClick={() => {
              const m = motivo.trim();
              if (!m) return aoAviso("Escreve o motivo rapidinho: é assim que a edição melhora.");
              setReprovando(false);
              setMotivo("");
              aoRevisar("reprovado", m);
            }}
          >
            Confirmar reprovação
          </button>
          <button type="button" className="cs-btn cs-btn-secondary" onClick={() => setReprovando(false)}>
            Cancelar
          </button>
        </div>
      </div>
    );
  }
  return (
    <ActionBar className="rev-barra">
      {status === "pendente" ? (
        <>
          <button type="button" className="cs-btn cs-btn-secondary rev-ruim" onClick={() => setReprovando(true)}>
            Reprovar
          </button>
          <button type="button" className="cs-btn cs-btn-primary" onClick={() => aoRevisar("aprovado")}>
            Aprovar
          </button>
        </>
      ) : (
        <button type="button" className="cs-btn cs-btn-secondary" onClick={() => aoRevisar("pendente")}>
          Voltar para pendente
        </button>
      )}
    </ActionBar>
  );
}
