"use client";

import { useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/design-system";
import "./gestos.css";

interface Props {
  children: ReactNode;
  acao: { rotulo: string; icone: IconName; aoAcionar(): void };
  /** Motivo de não poder agora (ex.: "Espere a edição terminar"): a ação aparece apagada. */
  desabilitada?: string | null;
}

const DECIDE = 10;
const REVELA = 80;
const LARGURA_ACAO = 96;

/**
 * 20/21: arrastar o item para a esquerda revela a ação atrás dele; soltar além de 40% da largura aciona, além de
 * 80 px deixa a ação à mostra. Movimento mais vertical que horizontal é rolagem e cancela. Tocar continua abrindo.
 */
export function LinhaArrastavel({ children, acao, desabilitada }: Props) {
  const [dx, setDx] = useState(0);
  const [aberta, setAberta] = useState(false);
  const inicio = useRef<{ x: number; y: number; modo: "?" | "h" | "v"; w: number } | null>(null);
  const arrastou = useRef(false);

  const fechar = () => {
    setDx(0);
    setAberta(false);
  };
  function acionar() {
    if (desabilitada) return;
    fechar();
    acao.aoAcionar();
  }

  return (
    <div className="lin-arr">
      {aberta || dx < 0 ? (
        <button
          type="button"
          className="lin-arr-acao"
          style={{ width: LARGURA_ACAO }}
          aria-label={desabilitada ?? acao.rotulo}
          title={desabilitada ?? undefined}
          disabled={!!desabilitada}
          onClick={acionar}
        >
          <Icon name={acao.icone} />
          <span className="caption">{desabilitada ? "Agora não" : acao.rotulo}</span>
        </button>
      ) : null}
      <div
        className="lin-arr-frente"
        style={{ transform: dx || aberta ? `translateX(${aberta && !dx ? -LARGURA_ACAO : dx}px)` : undefined }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          inicio.current = { x: e.clientX, y: e.clientY, modo: "?", w: e.currentTarget.getBoundingClientRect().width || 300 };
          arrastou.current = false;
        }}
        onPointerMove={(e) => {
          const i = inicio.current;
          if (!i) return;
          const mx = e.clientX - i.x;
          const my = e.clientY - i.y;
          if (i.modo === "?") {
            if (Math.abs(mx) < DECIDE && Math.abs(my) < DECIDE) return;
            i.modo = Math.abs(mx) > Math.abs(my) ? "h" : "v";
            if (i.modo === "h") {
              arrastou.current = true;
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }
          }
          if (i.modo === "h") setDx(Math.min(0, mx + (aberta ? -LARGURA_ACAO : 0)));
        }}
        onPointerUp={(e) => {
          const i = inicio.current;
          inicio.current = null;
          if (!i || i.modo !== "h") return;
          const puxou = -(e.clientX - i.x) + (aberta ? LARGURA_ACAO : 0);
          setDx(0);
          if (puxou >= i.w * 0.4 && !desabilitada) {
            setAberta(false);
            acao.aoAcionar();
          } else setAberta(puxou >= REVELA);
        }}
        onPointerCancel={() => {
          inicio.current = null;
          setDx(0);
        }}
        onClickCapture={(e) => {
          if (arrastou.current) {
            arrastou.current = false;
            e.preventDefault();
            e.stopPropagation();
          } else if (aberta) {
            e.preventDefault();
            e.stopPropagation();
            fechar();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}
