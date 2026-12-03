"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Tarefa = () => Promise<unknown>;

/** Recusa do servidor (4xx que não é limite nem tempo): repetir não adianta. */
const recusado = (e: unknown) => {
  const st = (e as { status?: number }).status;
  return typeof st === "number" && st >= 400 && st < 500 && st !== 408 && st !== 429;
};

/**
 * Fila de salvamento: em ordem; falha de rede ou do servidor para a fila até ela pedir de novo.
 * Uma mudança recusada (4xx) sai da fila e avisa (aoRecusar), para não travar as seguintes.
 * Enquanto houver algo para salvar, sair da página pede confirmação.
 */
export function useFila(aoRecusar?: () => void) {
  const fila = useRef<Tarefa[]>([]);
  const rodando = useRef(false);
  const recusa = useRef(aoRecusar);
  const [estado, setEstado] = useState<"salvo" | "salvando" | "erro">("salvo");
  useEffect(() => {
    recusa.current = aoRecusar;
  });
  const rodar = useCallback(async () => {
    if (rodando.current) return;
    rodando.current = true;
    setEstado("salvando");
    try {
      while (fila.current.length) {
        try {
          await fila.current[0]();
        } catch (e) {
          if (!recusado(e)) throw e;
          recusa.current?.();
        }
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
  useEffect(() => {
    if (estado === "salvo") return;
    const segurar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", segurar);
    return () => window.removeEventListener("beforeunload", segurar);
  }, [estado]);
  return { estado, por, tentar: rodar, vazia };
}
