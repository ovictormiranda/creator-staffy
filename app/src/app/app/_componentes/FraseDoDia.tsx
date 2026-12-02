"use client";

import { useState } from "react";
import { Modal } from "@/design-system";
import type { Frase } from "@/lib/frase/frase";

/** Uma linha abaixo do título do dia; ao tocar, o quadro com a frase inteira e a aplicação. */
export function FraseDoDia({ frase }: { frase: Frase }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" className="hoje-frase" onClick={() => setAberto(true)}>
        {frase.texto}
      </button>
      <Modal open={aberto} title="Para o seu dia" onClose={() => setAberto(false)}>
        <div style={{ display: "grid", gap: "var(--space-3)" }}>
          <p className="h3" style={{ margin: 0 }}>
            {frase.texto}
          </p>
          {frase.referencia ? (
            <p className="caption" style={{ margin: 0, color: "var(--muted)" }}>
              {frase.referencia}
            </p>
          ) : null}
          <p className="body" style={{ margin: 0, color: "var(--text-2)" }}>
            {frase.aplicacao}
          </p>
        </div>
      </Modal>
    </>
  );
}
