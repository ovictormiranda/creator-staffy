"use client";

import { useRef, useState } from "react";
import type { Parte, Passo } from "@/lib/gravacao/navegacao";
import { ESCALAS, guardarTamanho, lerTamanho } from "@/lib/gravacao/tamanho";
import { Teleprompter } from "./Teleprompter";

export type Ida = "cenario-" | "cenario+" | "parte-" | "parte+" | "anterior" | "proximo";
type Pos = { x: number; y: number };

const NOME: Record<Parte, string> = { gancho: "Gancho", corpo: "Corpo", final: "Final", cena: "Cena" };
const CHAVE = "cs-bloco-pos";
const PADRAO: Pos = { x: 3, y: 9 };
const SEGURAR_MS = 300;

function lerPos(): Pos {
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Pos | null;
    const ok = (n: unknown) => typeof n === "number" && n >= 0 && n <= 90;
    return p && ok(p.x) && ok(p.y) ? p : PADRAO;
  } catch {
    return PADRAO;
  }
}

interface Props {
  passo: Passo;
  modo: "parado" | "tele";
  gravando: boolean;
  aoModo(m: "parado" | "tele"): void;
  aoIr(a: Ida): void;
}

/** Bloco do roteiro por cima da câmera: segura e arrasta para onde ela quiser (posição guardada no aparelho). */
export function BlocoRoteiro({ passo, modo, gravando, aoModo, aoIr }: Props) {
  const [pos, setPos] = useState<Pos>(lerPos);
  const [tam, setTam] = useState(lerTamanho);
  const mudarTam = (d: number) => {
    const i = Math.min(ESCALAS.length - 1, Math.max(0, tam + d));
    setTam(i);
    guardarTamanho(i);
  };
  const arraste = useRef<{ timer: ReturnType<typeof setTimeout> | null; ativo: boolean; dx: number; dy: number }>({ timer: null, ativo: false, dx: 0, dy: 0 });
  const it = passo.take.it as { texto: string; acao?: string };

  function inicio(e: React.PointerEvent) {
    const a = arraste.current;
    const x = (e.clientX / window.innerWidth) * 100;
    const y = (e.clientY / window.innerHeight) * 100;
    a.dx = x - pos.x;
    a.dy = y - pos.y;
    a.timer = setTimeout(() => {
      a.ativo = true;
      a.timer = null;
    }, SEGURAR_MS);
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  }
  function mover(e: React.PointerEvent) {
    const a = arraste.current;
    if (!a.ativo) return;
    const limita = (n: number) => Math.min(90, Math.max(0, Math.round(n * 10) / 10));
    setPos({ x: limita((e.clientX / window.innerWidth) * 100 - a.dx), y: limita((e.clientY / window.innerHeight) * 100 - a.dy) });
  }
  function fim() {
    const a = arraste.current;
    if (a.timer) clearTimeout(a.timer);
    a.timer = null;
    if (!a.ativo) return;
    a.ativo = false;
    setPos((p) => {
      try {
        localStorage.setItem(CHAVE, JSON.stringify(p));
      } catch {
        // sem armazenamento: fica só nesta vez
      }
      return p;
    });
  }

  const botao = (rotulo: string, ida: Ida, txt: string) => (
    <button type="button" aria-label={rotulo} onClick={() => aoIr(ida)}>
      {txt}
    </button>
  );

  return (
    <section className="bloco" role="region" aria-label="Roteiro" style={{ left: `${pos.x}%`, top: `${pos.y}%`, ["--bloco-escala" as string]: ESCALAS[tam] }}>
      <div className="bloco-topo" aria-label="Segure para mover" onPointerDown={inicio} onPointerMove={mover} onPointerUp={fim} onPointerCancel={fim}>
        <span>
          Cenário {passo.cenario} · {NOME[passo.parte]} · {passo.take.n} de {passo.total}
        </span>
        <span className="bloco-modo" role="group" aria-label="Modo do texto">
          <button type="button" aria-pressed={modo === "parado"} onClick={() => aoModo("parado")}>
            Parado
          </button>
          <button type="button" aria-pressed={modo === "tele"} onClick={() => aoModo("tele")}>
            Teleprompter
          </button>
        </span>
        <span className="bloco-lupas" role="group" aria-label="Tamanho do texto">
          <button type="button" aria-label="Diminuir texto" disabled={tam === 0} onClick={() => mudarTam(-1)}>
            🔍−
          </button>
          <button type="button" aria-label="Aumentar texto" disabled={tam === ESCALAS.length - 1} onClick={() => mudarTam(1)}>
            🔍+
          </button>
        </span>
      </div>
      {modo === "tele" ? (
        <Teleprompter texto={it.texto} rodando={gravando} />
      ) : (
        <div className="bloco-texto">
          <p className="bloco-fala">{it.texto}</p>
          {it.acao ? <p className="bloco-acao">{it.acao}</p> : null}
        </div>
      )}
      <div className="bloco-ctl">
        <span>
          {botao("Cenário anterior", "cenario-", "◀")}
          <small>cenário</small>
          {botao("Próximo cenário", "cenario+", "▶")}
        </span>
        <span>
          {botao("Parte anterior", "parte-", "◀")}
          <small>parte</small>
          {botao("Próxima parte", "parte+", "▶")}
        </span>
        {botao("Take anterior", "anterior", "⏮")}
        <button type="button" className="bloco-prox" aria-label="Próximo take" onClick={() => aoIr("proximo")}>
          Próximo ⏭
        </button>
      </div>
    </section>
  );
}
