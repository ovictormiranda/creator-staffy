"use client";

import { useEffect, useRef, useState } from "react";

const CHAVE = "cs-tele-vel";
const PADRAO = 40;
const MIN = 10;
const MAX = 120;
const PASSO = 10;

function lerVelocidade(): number {
  try {
    const v = Number(localStorage.getItem(CHAVE));
    return v >= MIN && v <= MAX ? v : PADRAO;
  } catch {
    return PADRAO;
  }
}

/** Texto que sobe sozinho enquanto ela grava (px por segundo, guardado no aparelho). Recomeça a cada take. */
export function Teleprompter({ texto, rodando }: { texto: string; rodando: boolean }) {
  const [vel, setVel] = useState(lerVelocidade);
  const [pausado, setPausado] = useState(false);
  const rolo = useRef<HTMLDivElement | null>(null);
  const velRef = useRef(vel);
  useEffect(() => {
    velRef.current = vel;
  }, [vel]);

  useEffect(() => {
    const el = rolo.current;
    if (!el) return;
    let deslocado = 0;
    el.style.transform = "translateY(0px)";
    if (!rodando || pausado) return;
    let ultimo: number | null = null;
    let id = 0;
    const quadro = (t: number) => {
      if (ultimo !== null) deslocado += (velRef.current * (t - ultimo)) / 1000;
      ultimo = t;
      el.style.transform = `translateY(-${Math.round(deslocado)}px)`;
      id = requestAnimationFrame(quadro);
    };
    id = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(id);
  }, [rodando, pausado, texto]);

  const mudar = (d: number) => {
    const v = Math.min(MAX, Math.max(MIN, vel + d));
    setVel(v);
    try {
      localStorage.setItem(CHAVE, String(v));
    } catch {
      // sem armazenamento: vale só agora
    }
  };

  return (
    <div className="tele">
      <div className="tele-janela">
        <div ref={rolo} className="tele-rolo" data-testid="tele-rolo">
          {texto}
        </div>
      </div>
      <div className="tele-ctl">
        <span className="tele-rotulo">Velocidade</span>
        <button type="button" aria-label="Mais devagar" onClick={() => mudar(-PASSO)}>
          −
        </button>
        <button type="button" aria-pressed={pausado} onClick={() => setPausado((p) => !p)}>
          {pausado ? "Continuar" : "Pausar"}
        </button>
        <button type="button" aria-label="Mais rápido" onClick={() => mudar(PASSO)}>
          +
        </button>
      </div>
    </div>
  );
}
