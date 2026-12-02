"use client";

import { useEffect, useState } from "react";
import { tempoPreparo } from "@/lib/preparacao/acoes";
import type { Sessao } from "@/lib/preparacao/tipos";
import { mmss } from "./formato";

/** Tempo de preparação ao vivo (descontando as pausas). */
export function Cronometro({ sessao }: { sessao: Sessao }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (sessao.status !== "preparando") return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sessao.status]);
  return (
    <span className="prep-cronometro" aria-live="off">
      Preparando {mmss(tempoPreparo(sessao, agora))}
    </span>
  );
}
