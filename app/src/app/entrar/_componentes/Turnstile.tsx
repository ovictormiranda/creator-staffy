"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

const SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const ESPERA_SCRIPT = 15_000;

interface ApiTurnstile {
  render(el: HTMLElement, opcoes: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: ApiTurnstile;
  }
}

export interface TurnstileRef {
  reiniciar(): void;
}

interface Props {
  siteKey: string;
  onToken(token: string): void;
  onExpirar(): void;
  /** "script": o script não carregou (recarregar). "desafio": o Cloudflare recusou a verificação (vale tentar de novo). */
  onFalha(tipo: "script" | "desafio"): void;
  ref?: Ref<TurnstileRef>;
}

/** Carrega o script oficial uma vez por página. */
function carregarScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  let script = document.head.querySelector<HTMLScriptElement>(
    "script[data-turnstile]",
  );
  if (!script) {
    script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.dataset.turnstile = "";
    document.head.appendChild(script);
  }
  const s = script;
  return new Promise((resolve, reject) => {
    // Rede ruim pode nunca disparar load nem error: desiste em 15 s. O script que falhou sai da página,
    // para a próxima tentativa (recarregar) baixar de novo.
    const desistir = () => {
      clearTimeout(limite);
      s.remove();
      reject(new Error("turnstile"));
    };
    const limite = setTimeout(desistir, ESPERA_SCRIPT);
    s.addEventListener(
      "load",
      () => {
        clearTimeout(limite);
        resolve();
      },
      { once: true },
    );
    s.addEventListener("error", desistir, { once: true });
  });
}

/** Captcha do Cloudflare (modo gerenciado: normalmente não pede interação). */
export function Turnstile({
  siteKey,
  onToken,
  onExpirar,
  onFalha,
  ref,
}: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  // Sempre a versão mais nova dos callbacks, sem recriar o widget a cada render.
  const avisos = useRef({ onToken, onExpirar, onFalha });
  useEffect(() => {
    avisos.current = { onToken, onExpirar, onFalha };
  });

  useImperativeHandle(ref, () => ({
    reiniciar() {
      if (id.current && window.turnstile) window.turnstile.reset(id.current);
    },
  }));

  useEffect(() => {
    let ativo = true;
    carregarScript()
      .then(() => {
        if (!ativo || !caixa.current || !window.turnstile) return;
        id.current = window.turnstile.render(caixa.current, {
          sitekey: siteKey,
          callback: (t: string) => avisos.current.onToken(t),
          "expired-callback": () => avisos.current.onExpirar(),
          // Erros do desafio (ex.: 600010) valem nova tentativa; true diz ao Turnstile que tratamos.
          "error-callback": () => {
            avisos.current.onFalha("desafio");
            return true;
          },
          appearance: "interaction-only",
          language: "pt-br",
        });
      })
      .catch(() => {
        if (ativo) avisos.current.onFalha("script");
      });
    return () => {
      ativo = false;
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
    };
  }, [siteKey]);

  return <div ref={caixa} />;
}
