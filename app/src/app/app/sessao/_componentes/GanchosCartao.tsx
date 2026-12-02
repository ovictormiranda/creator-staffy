"use client";

import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/design-system";

interface Props {
  total: number;
  /** Desenha o gancho i (o cartão grande). */
  cartao(i: number): ReactNode;
  aoSair(): void;
}

const LIMIAR_PX = 60;

/** Ganchos um por vez, grandes, para revisar com calma; passa de lado com o dedo. */
export function GanchosCartao({ total, cartao, aoSair }: Props) {
  const [escolhido, setI] = useState(0);
  // o plano pode encolher com o cartão aberto (mudar a quantidade, ou o outro aparelho): fica no último que sobrou
  const i = Math.max(0, Math.min(escolhido, total - 1));
  const inicio = useRef<number | null>(null);
  const ir = (d: number) => setI(Math.min(total - 1, Math.max(0, i + d)));
  return (
    <div
      className="prep-cartao"
      onPointerDown={(e) => (inicio.current = e.clientX)}
      onPointerUp={(e) => {
        if (inicio.current === null) return;
        const dx = e.clientX - inicio.current;
        inicio.current = null;
        if (Math.abs(dx) >= LIMIAR_PX) ir(dx < 0 ? 1 : -1);
      }}
    >
      <p className="caption" aria-live="polite">
        G{i + 1} de {total}
      </p>
      {cartao(i)}
      <div className="prep-cartao-pontos" aria-hidden>
        {Array.from({ length: total }, (_, j) => (
          <s key={j} className={j <= i ? "on" : undefined} />
        ))}
      </div>
      <div className="prep-cartao-barra">
        <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => ir(-1)}>
          Anterior
        </Button>
        <Button size="sm" variant="ghost" onClick={aoSair}>
          Pular o resto
        </Button>
        {i < total - 1 ? (
          <Button size="sm" onClick={() => ir(1)}>
            Próximo
          </Button>
        ) : (
          <Button size="sm" onClick={aoSair}>
            Concluir
          </Button>
        )}
      </div>
    </div>
  );
}
