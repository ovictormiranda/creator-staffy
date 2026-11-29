"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "./Icon";

export interface ToastProps {
  tone?: "success" | "error" | "info";
  message?: React.ReactNode;
  action?: string;
  onAction?: () => void;
  onClose?: () => void;
  className?: string;
  children?: React.ReactNode;
}

export interface ToastOptions extends ToastProps {
  /** Em ms; 0 mantém até fechar. Padrão 5000. */
  duration?: number;
}

const ICONE: Record<string, IconName> = { success: "check", error: "alert", info: "info" };

export function Toast({ tone = "info", message, action, onAction, onClose, className, children }: ToastProps) {
  return (
    <div className={cn("cs-toast", `cs-toast-${tone}`, className)} role={tone === "error" ? "alert" : "status"}>
      <Icon name={ICONE[tone] || "info"} />
      <span className="cs-toast-msg">{message || children}</span>
      {action ? (
        <button type="button" className="cs-toast-action" onClick={onAction}>
          {action}
        </button>
      ) : null}
      {onClose ? (
        <button type="button" className="cs-toast-x" aria-label="Fechar aviso" onClick={onClose}>
          <Icon name="close" size="sm" />
        </button>
      ) : null}
    </div>
  );
}

type Aviso = ToastOptions & { id: number };
let avisos: Aviso[] = [];
let ouvintes: Array<(lista: Aviso[]) => void> = [];
let sequencia = 0;

const emitir = () => ouvintes.forEach((f) => f(avisos.slice()));
const dispensar = (id: number) => {
  avisos = avisos.filter((a) => a.id !== id);
  emitir();
};

/** Mostra um aviso (no máximo 3 na tela). Devolve o id. */
export function toast(opcoes: ToastOptions | string): number {
  const o = typeof opcoes === "string" ? { message: opcoes } : opcoes;
  const aviso: Aviso = { tone: "info", duration: 5000, ...o, id: ++sequencia };
  avisos = [...avisos, aviso].slice(-3);
  emitir();
  if (aviso.duration) setTimeout(() => dispensar(aviso.id), aviso.duration);
  return aviso.id;
}

export interface ToastViewportProps {
  contained?: boolean;
}

export function ToastViewport({ contained }: ToastViewportProps) {
  const [lista, setLista] = useState<Aviso[]>(() => avisos.slice());
  useEffect(() => {
    ouvintes.push(setLista);
    return () => {
      ouvintes = ouvintes.filter((f) => f !== setLista);
    };
  }, []);
  return (
    <div className={cn("cs-toasts", contained && "cs-contained")} aria-live="polite">
      {lista.map((a) => (
        <Toast
          key={a.id}
          tone={a.tone}
          message={a.message}
          action={a.action}
          onAction={() => {
            a.onAction?.();
            dispensar(a.id);
          }}
          onClose={() => dispensar(a.id)}
        />
      ))}
    </div>
  );
}
