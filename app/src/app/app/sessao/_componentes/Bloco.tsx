"use client";

import type { ReactNode } from "react";
import { Icon } from "@/design-system";

interface Props {
  titulo: string;
  resumo: string;
  estado: "ok" | "falta" | "extra";
  aberto: boolean;
  aoAlternar(): void;
  children: ReactNode;
}

/** Bloco recolhível com o estado em uma linha ("15 prontos", "3 de no mínimo 4"). */
export function Bloco({ titulo, resumo, estado, aberto, aoAlternar, children }: Props) {
  return (
    <section className={`prep-bloco${aberto ? " prep-bloco-aberto" : ""}`}>
      <button type="button" className="prep-bloco-cab" aria-expanded={aberto} onClick={aoAlternar}>
        <span className={`prep-bloco-num prep-bloco-${estado}`} aria-hidden>
          {estado === "ok" ? "✓" : estado === "falta" ? "!" : "+"}
        </span>
        <span className="prep-bloco-txt">
          <b>{titulo}</b>
          <span className="caption">{resumo}</span>
        </span>
        <span className="prep-bloco-seta" aria-hidden>
          <Icon name="chevronDown" />
        </span>
      </button>
      {aberto ? <div className="prep-bloco-corpo">{children}</div> : null}
    </section>
  );
}
