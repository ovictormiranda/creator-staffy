"use client";

export interface TentativaNaFolha {
  id: string;
  tentativa: number;
  boa: boolean;
  /** ainda no aparelho (dá para assistir) */
  local: boolean;
  incompleta?: boolean;
}

interface Props {
  titulo: string;
  tentativas: TentativaNaFolha[];
  atual: string | null;
  /** endereço do arquivo do take no aparelho, para assistir antes de decidir */
  previa?: string | null;
  aoBoa(id: string): void;
  aoGuardar(): void;
  aoDescartar(id: string): void;
}

/** Depois de parar um take: essa é a boa, guardar e gravar de novo, ou descartar. */
export function FolhaTake({ titulo, tentativas, atual, previa, aoBoa, aoGuardar, aoDescartar }: Props) {
  const sel = tentativas.find((t) => t.id === atual) ?? tentativas[tentativas.length - 1];
  return (
    <section className="folha" role="dialog" aria-label={titulo}>
      <div className="folha-cabeca">
        {previa ? <video className="folha-video" src={previa} aria-label="Prévia do take" controls playsInline loop autoPlay muted /> : null}
        <h2>{titulo}</h2>
      </div>
      {tentativas.length > 1 ? (
        <div className="folha-tentativas" role="group" aria-label="Tentativas deste take">
          {tentativas.map((t) => (
            <button key={t.id} type="button" aria-pressed={t.boa} onClick={() => aoBoa(t.id)}>
              {t.tentativa}
              {t.boa ? " ✓ boa" : ""}
              {t.local ? "" : " · enviada"}
              {t.incompleta ? " · incompleta" : ""}
            </button>
          ))}
        </div>
      ) : null}
      {sel ? (
        <>
          <button type="button" className="cs-btn cs-btn-primary" onClick={() => aoBoa(sel.id)}>
            Essa é a boa ✓
          </button>
          <button type="button" className="cs-btn cs-btn-secondary" onClick={aoGuardar}>
            Guardar e gravar de novo
          </button>
          <button type="button" className="cs-btn cs-btn-ghost folha-descartar" onClick={() => aoDescartar(sel.id)}>
            Descartar
          </button>
        </>
      ) : null}
    </section>
  );
}
