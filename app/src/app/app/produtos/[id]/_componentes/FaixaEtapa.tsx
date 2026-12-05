import { ETAPAS, ROTULO_ETAPA, type Etapa } from "@/lib/produtos/etapas";

const PASSOS = ETAPAS.filter((e) => e !== "finalizado");

/** Curadoria → Gravação → Edição → Revisão: feitas, a atual e as próximas (Finalizado = todas feitas). */
export function FaixaEtapa({ etapa }: { etapa: Etapa | null }) {
  const i =
    etapa === "finalizado" ? PASSOS.length : etapa ? PASSOS.indexOf(etapa) : -1;
  return (
    <ol className="faixa-etapa" aria-label="Etapa">
      {PASSOS.map((e, k) => (
        <li
          key={e}
          className={k < i ? "feita" : k === i ? "atual" : "proxima"}
          aria-current={k === i ? "step" : undefined}
        >
          {k < i ? "✓ " : ""}
          {ROTULO_ETAPA[e]}
        </li>
      ))}
      {etapa === "finalizado" ? (
        <li className="atual" aria-current="step">
          Finalizado
        </li>
      ) : null}
    </ol>
  );
}
