"use client";

import { useEffect, useState } from "react";
import { tempoGravacao, tempoPreparo } from "@/lib/preparacao/acoes";
import type { Sessao } from "@/lib/preparacao/tipos";
import { mmss } from "./formato";

/** Tempo da etapa ao vivo (descontando as pausas): preparação ou gravação. */
export function Cronometro({ sessao }: { sessao: Sessao }) {
  const [agora, setAgora] = useState(() => Date.now());
  const gravando = sessao.status === "gravando";
  useEffect(() => {
    if (sessao.status !== "preparando" && sessao.status !== "gravando") return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sessao.status]);
  return (
    <span className={`prep-cronometro${gravando ? " prep-cronometro-rec" : ""}`} aria-live="off">
      {gravando ? `Gravando ${mmss(tempoGravacao(sessao, agora))}` : `Preparando ${mmss(tempoPreparo(sessao, agora))}`}
    </span>
  );
}
