"use client";

import { useEffect, useState } from "react";

/** Hora atual que começa igual à do servidor (sem diferença na hidratação) e anda a cada minuto. */
export function useAgora(inicialIso: string): Date {
  const [agora, setAgora] = useState(() => new Date(inicialIso));
  useEffect(() => {
    const primeiro = setTimeout(() => setAgora(new Date()), 0);
    const t = setInterval(() => setAgora(new Date()), 60_000);
    return () => {
      clearTimeout(primeiro);
      clearInterval(t);
    };
  }, []);
  return agora;
}
