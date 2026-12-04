"use client";

import { useEffect, useState } from "react";
import type { Guarda } from "@/lib/gravacao/guarda";

/** Endereço para assistir o take `l:<nome>` que ainda está no aparelho; null para os já enviados ou enquanto carrega. */
export function usePrevia(guarda: Guarda, sessaoId: string, atual: string | null): string | null {
  const [carregada, setCarregada] = useState<{ de: string; url: string } | null>(null);
  useEffect(() => {
    if (!atual?.startsWith("l:")) return;
    let url: string | null = null;
    let valendo = true;
    guarda.arquivo(sessaoId, atual.slice(2)).then(
      (f) => {
        if (!valendo) return;
        url = URL.createObjectURL(f);
        setCarregada({ de: atual, url });
      },
      () => {},
    );
    return () => {
      valendo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [guarda, sessaoId, atual]);
  return carregada && carregada.de === atual ? carregada.url : null;
}
