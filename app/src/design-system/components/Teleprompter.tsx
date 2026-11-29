"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Checkbox } from "./Checkbox";
import { fmtClock } from "./format";
import { Icon } from "./Icon";

export interface TeleprompterScene {
  label: string;
  title?: string;
  text: string;
  done?: boolean;
}

export interface TeleprompterProps {
  scenes: TeleprompterScene[];
  defaultScene?: number;
  /** 28–64, padrão 40. */
  fontSize?: number;
  /** 1–10, padrão 3. */
  speed?: number;
  mode?: "auto" | "manual";
  onExit?: () => void;
  onToggleDone?: (index: number, done: boolean) => void;
  /** ms até as barras sumirem durante a rolagem, padrão 2500. */
  hideAfter?: number;
  elapsed?: number;
  className?: string;
}

/** Teleprompter (sempre escuro). Toque no texto inicia/pausa no modo automático. */
export function Teleprompter(p: TeleprompterProps) {
  const cenas = p.scenes || [];
  const [atual, setAtual] = useState(p.defaultScene || 0);
  const [feitas, setFeitas] = useState(() => cenas.map((s) => !!s.done));
  const [tamanho, setTamanho] = useState(p.fontSize || 40);
  const [velocidade, setVelocidade] = useState(p.speed || 3);
  const [modo, setModo] = useState(p.mode || "auto");
  const [rodando, setRodando] = useState(false);
  const [barrasVisiveis, setBarrasVisiveis] = useState(true);
  const [decorrido, setDecorrido] = useState(p.elapsed || 0);
  const [linha, setLinha] = useState(0);
  const [gaveta, setGaveta] = useState(false);
  const rolagem = useRef<HTMLDivElement>(null);
  const esconder = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const acumulado = useRef(0);

  const cena = cenas[atual] || { label: "", text: "" };
  const linhas = (cena.text || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const qtdFeitas = feitas.filter(Boolean).length;

  const cutucar = () => {
    setBarrasVisiveis(true);
    clearTimeout(esconder.current);
    esconder.current = setTimeout(() => setBarrasVisiveis(false), p.hideAfter || 2500);
  };
  // Como no original: rodando, as barras somem depois de hideAfter; ao parar, voltam e ficam.
  // No modo Manual, um toque no texto mostra as barras e agenda o sumiço.
  const parar = () => {
    clearTimeout(esconder.current);
    setBarrasVisiveis(true);
  };
  const definirRodando = (proximo: boolean) => {
    setRodando(proximo);
    if (proximo) cutucar();
    else parar();
  };

  useEffect(() => () => clearTimeout(esconder.current), []);

  useEffect(() => {
    if (!rodando) return;
    const t = setInterval(() => setDecorrido((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [rodando]);

  useEffect(() => {
    if (!rodando || modo !== "auto") return;
    let ultimo = performance.now();
    let quadro = 0;
    const passo = (agora: number) => {
      const el = rolagem.current;
      if (!el) return;
      acumulado.current += velocidade * 0.018 * (agora - ultimo) * (tamanho / 40);
      ultimo = agora;
      if (acumulado.current >= 1) {
        const px = Math.floor(acumulado.current);
        el.scrollTop += px;
        acumulado.current -= px;
      }
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
        setRodando(false);
        clearTimeout(esconder.current);
        setBarrasVisiveis(true);
        return;
      }
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [rodando, modo, velocidade, tamanho]);

  const aoRolar = () => {
    const el = rolagem.current;
    if (!el) return;
    const marca = el.scrollTop + el.clientHeight * 0.38;
    let melhor = 0;
    el.querySelectorAll<HTMLElement>(".cs-tp-line").forEach((n, k) => {
      if (n.offsetTop <= marca) melhor = k;
    });
    if (melhor !== linha) setLinha(melhor);
  };
  const tocarPalco = () => {
    if (modo === "auto") definirRodando(!rodando);
    else cutucar();
  };
  const alternarFeita = (k: number) => {
    const d = feitas.slice();
    d[k] = !d[k];
    setFeitas(d);
    p.onToggleDone?.(k, d[k]);
  };
  const escolher = (k: number) => {
    setAtual(k);
    definirRodando(false);
    setGaveta(false);
    if (rolagem.current) rolagem.current.scrollTop = 0;
    setLinha(0);
  };

  const lista = (
    <Fragment>
      <div className="cs-tp-sidehead">
        <div className="cs-tp-sidehead-row">
          <span>{`${qtdFeitas} de ${cenas.length} gravados`}</span>
          {gaveta ? (
            <button type="button" className="cs-tp-btn" aria-label="Fechar roteiro" onClick={() => setGaveta(false)}>
              <Icon name="close" />
            </button>
          ) : null}
        </div>
        <div className="cs-tp-prog" role="progressbar" aria-valuenow={qtdFeitas} aria-valuemin={0} aria-valuemax={cenas.length} aria-label="Cenas gravadas">
          <i style={{ width: `${cenas.length ? (qtdFeitas / cenas.length) * 100 : 0}%` }} />
        </div>
      </div>
      <div className="cs-tp-list" role="list">
        {cenas.map((sc, k) => (
          <div key={k} role="listitem" className="cs-tp-item" aria-current={k === atual ? "true" : undefined} data-done={feitas[k] ? "true" : undefined}>
            <Checkbox size="lg" checked={!!feitas[k]} onChange={() => alternarFeita(k)} aria-label={`Marcar ${sc.label} como gravado`} />
            <button type="button" className="cs-tp-item-btn" onClick={() => escolher(k)}>
              <b>{sc.label}</b>
              <span>{sc.title}</span>
            </button>
          </div>
        ))}
      </div>
    </Fragment>
  );

  return (
    <div
      className={cn("cs-tp", p.className)}
      data-theme="dark"
      data-chrome={barrasVisiveis ? "shown" : "hidden"}
      onPointerMove={rodando ? cutucar : undefined}
    >
      <aside className="cs-tp-side" aria-label="Roteiro">{lista}</aside>
      <div className="cs-tp-stage">
        <div className="cs-tp-top">
          <button type="button" className="cs-tp-btn cs-tp-listbtn" aria-label="Abrir roteiro" onClick={() => setGaveta(true)}>
            <Icon name="list" />
          </button>
          <div className="cs-tp-scene">
            <b>{cena.label}</b>
            <span>{cena.title}</span>
          </div>
          <span className="cs-tp-timer" data-on={rodando ? "true" : "false"} aria-label={`Tempo de gravação ${fmtClock(decorrido)}`}>
            <span className="cs-tp-rec" />
            {fmtClock(decorrido)}
          </span>
          <button type="button" className="cs-tp-btn" onClick={p.onExit}>
            <Icon name="exit" />
            Sair
          </button>
        </div>
        <div ref={rolagem} className="cs-tp-scroll" onScroll={aoRolar} onClick={tocarPalco} style={{ fontSize: `${tamanho}px` }} aria-live="off">
          <div className="cs-tp-spacer" aria-hidden />
          {linhas.map((l, k) => (
            <p key={k} className={cn("cs-tp-line", k === linha && "is-current")}>{l}</p>
          ))}
          <div className="cs-tp-spacer-end" aria-hidden />
        </div>
        <div className="cs-tp-bottom">
          <div className="cs-tp-group" role="group" aria-label="Tamanho do texto">
            <button type="button" className="cs-tp-btn" aria-label="Diminuir texto" disabled={tamanho <= 28} onClick={() => setTamanho(Math.max(28, tamanho - 4))}>A−</button>
            <span>{`${tamanho}px`}</span>
            <button type="button" className="cs-tp-btn" aria-label="Aumentar texto" disabled={tamanho >= 64} onClick={() => setTamanho(Math.min(64, tamanho + 4))}>A+</button>
          </div>
          <button type="button" className="cs-tp-btn cs-tp-btn-main" aria-label={rodando ? "Pausar" : "Iniciar"} onClick={() => definirRodando(!rodando)}>
            <Icon name={rodando ? "pause" : "play"} />
          </button>
          <div className="cs-tp-group" role="group" aria-label="Velocidade">
            <button type="button" className="cs-tp-btn" aria-label="Mais devagar" disabled={velocidade <= 1 || modo !== "auto"} onClick={() => setVelocidade(velocidade - 1)}>
              <Icon name="minus" />
            </button>
            <span>{`Vel. ${velocidade}`}</span>
            <button type="button" className="cs-tp-btn" aria-label="Mais rápido" disabled={velocidade >= 10 || modo !== "auto"} onClick={() => setVelocidade(velocidade + 1)}>
              <Icon name="plus" />
            </button>
          </div>
          <div className="cs-tp-group" role="group" aria-label="Modo de rolagem">
            <button type="button" className="cs-tp-btn" aria-pressed={modo === "auto" ? "true" : "false"} onClick={() => setModo("auto")}>Auto</button>
            <button type="button" className="cs-tp-btn" aria-pressed={modo === "manual" ? "true" : "false"} onClick={() => setModo("manual")}>Manual</button>
          </div>
        </div>
      </div>
      {gaveta ? <div className="cs-tp-drawer" role="dialog" aria-label="Roteiro">{lista}</div> : null}
    </div>
  );
}
