"use client";

import { useCallback, useRef, useState } from "react";

type Tarefa = () => Promise<unknown>;

/** Fila de salvamento: em ordem, para na primeira falha e só continua quando ela pede de novo. */
export function useFila() {
  const fila = useRef<Tarefa[]>([]);
  const rodando = useRef(false);
  const [estado, setEstado] = useState<"salvo" | "salvando" | "erro">("salvo");
  const rodar = useCallback(async () => {
    if (rodando.current) return;
    rodando.current = true;
    setEstado("salvando");
    try {
      while (fila.current.length) {
        await fila.current[0]();
        fila.current.shift();
      }
      setEstado("salvo");
    } catch {
      setEstado("erro");
    } finally {
      rodando.current = false;
    }
  }, []);
  const por = useCallback(
    (t: Tarefa) => {
      fila.current.push(t);
      void rodar();
    },
    [rodar],
  );
  /** Espera a fila esvaziar (para concluir depois do último salvamento). */
  const vazia = useCallback(async () => {
    while (rodando.current) await new Promise((r) => setTimeout(r, 50));
    if (fila.current.length) throw new Error("não salvo");
  }, []);
  return { estado, por, tentar: rodar, vazia };
}
