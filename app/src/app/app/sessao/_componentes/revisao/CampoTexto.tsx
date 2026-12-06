"use client";

import { useState } from "react";
import { atual, type Slot } from "@/lib/revisao/regras";

interface Props {
  rotulo: string;
  slot: Slot;
  podeEditar: boolean;
  linhas: number;
  gerando: boolean;
  aoAnterior(): void;
  aoTrocar(): void;
  aoEditar(texto: string): void;
  aoIA(): void;
  aoCopiar(texto: string): void;
}

/** Headline, legenda ou hashtags: versões (Anterior / Outra versão), Editar, Reescrever com o Staffy e Copiar, como no protótipo. */
export function CampoTexto({ rotulo, slot, podeEditar, linhas, gerando, aoAnterior, aoTrocar, aoEditar, aoIA, aoCopiar }: Props) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  const texto = atual(slot);
  return (
    <fieldset className="rev-campo" aria-label={rotulo}>
      <div className="rev-campo-topo">
        <b>{rotulo}</b>
        <span className="caption">
          versão {slot.i + 1}/{slot.hist.length}
        </span>
      </div>
      {rascunho !== null ? (
        <>
          <textarea rows={linhas} value={rascunho} onChange={(e) => setRascunho(e.target.value)} autoFocus />
          <div className="rev-acoes">
            <button
              type="button"
              className="cs-btn cs-btn-primary"
              onClick={() => {
                aoEditar(rascunho.trim());
                setRascunho(null);
              }}
            >
              Salvar
            </button>
            <button type="button" className="cs-btn cs-btn-secondary" onClick={() => setRascunho(null)}>
              Cancelar
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="rev-texto">{texto}</p>
          <div className="rev-acoes">
            {podeEditar ? (
              <>
                <button type="button" className="cs-btn cs-btn-secondary" disabled={slot.i === 0} onClick={aoAnterior}>
                  Anterior
                </button>
                <button type="button" className="cs-btn cs-btn-secondary" onClick={aoTrocar}>
                  Outra versão
                </button>
                <button type="button" className="cs-btn cs-btn-secondary" onClick={() => setRascunho(texto)}>
                  Editar
                </button>
                <button type="button" className="cs-btn cs-btn-secondary" disabled={gerando} onClick={aoIA}>
                  {gerando ? "Reescrevendo…" : "Reescrever com o Staffy"}
                </button>
              </>
            ) : null}
            <button type="button" className="cs-btn cs-btn-secondary" onClick={() => aoCopiar(texto)}>
              Copiar
            </button>
          </div>
        </>
      )}
    </fieldset>
  );
}
