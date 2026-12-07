"use client";

import { useEffect } from "react";
import type { EtapaTrabalho } from "./blocos";

const MINUTO = 60_000;
const PARADA = 10 * MINUTO;
const TOQUES = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;

/** 23: com a página visível, bate o ponto a cada minuto; com `exigeToque`, só se ela mexeu nos últimos 10 min. */
export function usePonto(sessaoId: string | null, etapa: EtapaTrabalho | null, { exigeToque = true }: { exigeToque?: boolean } = {}) {
  useEffect(() => {
    if (!sessaoId || !etapa) return;
    let ultimoToque = Date.now();
    const tocar = () => {
      ultimoToque = Date.now();
    };
    const bater = () => {
      if (document.visibilityState !== "visible") return;
      if (exigeToque && Date.now() - ultimoToque > PARADA) return;
      void fetch("/api/trabalho/ponto", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sessaoId, etapa }) }).catch(() => {});
    };
    for (const t of TOQUES) window.addEventListener(t, tocar, { passive: true, capture: true });
    bater();
    const id = setInterval(bater, MINUTO);
    return () => {
      clearInterval(id);
      for (const t of TOQUES) window.removeEventListener(t, tocar, { capture: true });
    };
  }, [sessaoId, etapa, exigeToque]);
}
