"use client";

import { useRef, useState, type ReactNode } from "react";
import { Icon } from "@/design-system";
import "./gestos.css";

interface Props<T> {
  itens: T[];
  chave(t: T): string;
  nome(t: T): string;
  render(t: T, i: number): ReactNode;
  aoReordenar(ids: string[]): void;
  /** Sem alça (quem só vê). */
  fixa?: boolean;
}

const mover = <T,>(xs: T[], de: number, para: number) => {
  const r = [...xs];
  const [x] = r.splice(de, 1);
  r.splice(para, 0, x);
  return r;
};

/** 21: segurar a alça e arrastar para cima/baixo reordena; com a alça em foco, ↑/↓ também (anunciado). */
export function ListaOrdenavel<T>({ itens, chave, nome, render, aoReordenar, fixa }: Props<T>) {
  const [arrasto, setArrasto] = useState<{ de: number; dy: number } | null>(null);
  const [anuncio, setAnuncio] = useState("");
  const inicio = useRef<{ y: number; h: number; de: number } | null>(null);
  const alcas = useRef<(HTMLButtonElement | null)[]>([]);

  function trocar(de: number, para: number) {
    if (para < 0 || para >= itens.length || para === de) return;
    const novos = mover(itens, de, para);
    aoReordenar(novos.map(chave));
    setAnuncio(`${nome(itens[de])} agora é o ${para + 1}º`);
    requestAnimationFrame(() => alcas.current[para]?.focus());
  }

  return (
    <>
      <ol className="lista-ord">
        {itens.map((t, i) => (
          <li
            key={chave(t)}
            className={`lista-ord-item${arrasto?.de === i ? " lista-ord-arrastando" : ""}`}
            style={arrasto?.de === i ? { transform: `translateY(${arrasto.dy}px)` } : undefined}
          >
            {fixa ? null : (
              <button
                type="button"
                ref={(el) => {
                  alcas.current[i] = el;
                }}
                className="lista-ord-alca"
                aria-label={`Mover ${nome(t)}`}
                aria-describedby="lista-ord-dica"
                onKeyDown={(e) => {
                  if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                  e.preventDefault();
                  trocar(i, e.key === "ArrowUp" ? i - 1 : i + 1);
                }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  const li = e.currentTarget.closest("li");
                  inicio.current = { y: e.clientY, h: li?.getBoundingClientRect().height || 60, de: i };
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  setArrasto({ de: i, dy: 0 });
                }}
                onPointerMove={(e) => {
                  if (inicio.current) setArrasto({ de: inicio.current.de, dy: e.clientY - inicio.current.y });
                }}
                onPointerUp={(e) => {
                  const ini = inicio.current;
                  inicio.current = null;
                  setArrasto(null);
                  if (!ini) return;
                  const passos = Math.round((e.clientY - ini.y) / ini.h);
                  trocar(ini.de, Math.max(0, Math.min(itens.length - 1, ini.de + passos)));
                }}
                onPointerCancel={() => {
                  inicio.current = null;
                  setArrasto(null);
                }}
              >
                <Icon name="grip" />
              </button>
            )}
            <span className="lista-ord-n" aria-hidden="true">
              {i + 1}
            </span>
            <div className="lista-ord-conteudo">{render(t, i)}</div>
          </li>
        ))}
      </ol>
      <p id="lista-ord-dica" hidden>
        Segure e arraste, ou use as setas para cima e para baixo.
      </p>
      <p className="sr-only" aria-live="polite">
        {anuncio}
      </p>
    </>
  );
}
