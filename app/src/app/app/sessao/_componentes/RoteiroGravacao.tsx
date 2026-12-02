"use client";

import { useState } from "react";
import { Button, Modal } from "@/design-system";
import type { Acao } from "@/lib/preparacao/acoes";
import { plano, type Take } from "@/lib/preparacao/regras";
import type { Sessao } from "@/lib/preparacao/tipos";

const TECLAS = ["CENÁRIO 1, 2…", "GANCHO", "MÓDULO", "FINAL", "DE NOVO", "ESSA É A BOA"];
const ESCALA_MIN = 0.8;
const ESCALA_MAX = 1.9;
const PASSO = 0.15;

interface Props {
  sessao: Sessao;
  podeEditar: boolean;
  despachar(a: Acao): string | undefined;
}

/** Roteiro para consultar durante a gravação (iPad, computador ou o próprio celular), como no protótipo. */
export function RoteiroGravacao({ sessao, podeEditar, despachar }: Props) {
  const [escala, setEscala] = useState(1);
  const [confirmando, setConfirmando] = useState(false);
  const feitos = (sessao.feitos ?? {}) as Record<string, boolean>;
  const cenarios = plano(sessao);
  const unico = sessao.tipo === "unico";

  const take = (x: Take) => {
    const it = x.it as { texto: string; headline?: string; acao?: string; link?: string; ref?: string };
    const feito = !!feitos[x.k];
    return (
      <li key={x.k}>
        <button type="button" className="grav-take" aria-pressed={feito} disabled={!podeEditar} onClick={() => despachar({ t: "feito", k: x.k, v: !feito })}>
          <span className="grav-take-n">{x.n}</span>{" "}
          <span className="grav-take-txt">
            <span className="grav-take-fala">{it.texto}</span>
            {it.headline ? <span className="grav-take-extra">Headline: {it.headline}</span> : null}
            {it.acao ? <span className="grav-take-extra">{it.acao}</span> : null}
          </span>
          <span className="grav-take-marca" aria-hidden>
            {feito ? "✓" : ""}
          </span>
        </button>
        {it.link ? (
          <a className="caption grav-take-ref" href={it.link} target="_blank" rel="noreferrer">
            ver vídeo de referência{it.ref ? ` (${it.ref})` : ""}
          </a>
        ) : null}
      </li>
    );
  };
  const grupo = (titulo: string, xs: Take[]) =>
    xs.length ? (
      <div className="grav-grupo">
        <h4 className="label">{titulo}</h4>
        <ul>{xs.map(take)}</ul>
      </div>
    ) : null;

  return (
    <section className="grav" data-testid="roteiro-gravacao" style={{ "--escala": String(escala) } as React.CSSProperties}>
      <div className="grav-barra">
        {podeEditar ? (
          <Button size="sm" variant="ghost" onClick={() => setConfirmando(true)}>
            Voltar para a preparação
          </Button>
        ) : null}
        <span className="grav-letra">
          <Button size="sm" variant="secondary" aria-label="Diminuir a letra" disabled={escala <= ESCALA_MIN} onClick={() => setEscala((e) => Math.max(ESCALA_MIN, +(e - PASSO).toFixed(2)))}>
            A−
          </Button>
          <Button size="sm" variant="secondary" aria-label="Aumentar a letra" disabled={escala >= ESCALA_MAX} onClick={() => setEscala((e) => Math.min(ESCALA_MAX, +(e + PASSO).toFixed(2)))}>
            A+
          </Button>
        </span>
      </div>
      {unico ? null : (
        <ul className="grav-teclas" aria-label="Palavras-chave">
          {TECLAS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      {cenarios.map((c) => (
        <section key={c.nome} className="grav-cenario">
          <h3 className="h3">{c.nome}</h3>
          {c.cenas ? (
            grupo("Cenas, nesta ordem", c.cenas)
          ) : (
            <>
              {c.fala ? <p className="body-sm">Ao chegar aqui, diga “{c.fala}”.</p> : null}
              {grupo("Diga “GANCHO” antes de cada um", c.g)}
              {grupo("Diga “MÓDULO”", c.m)}
              {grupo("Diga “FINAL”", c.c)}
            </>
          )}
        </section>
      ))}
      {podeEditar ? (
        <div className="grav-fim">
          <Button variant="accent" size="auto" block onClick={() => despachar({ t: "terminei", agora: Date.now() })}>
            Terminei de gravar
          </Button>
        </div>
      ) : null}
      <Modal
        open={confirmando}
        title="Voltar para a preparação?"
        description="O cronômetro da gravação para e o da preparação continua de onde parou. O que você já marcou como gravado continua marcado."
        onClose={() => setConfirmando(false)}
        actions={[
          <Button key="sim" onClick={() => (setConfirmando(false), despachar({ t: "voltarPrep", agora: Date.now() }))}>
            Voltar para a preparação
          </Button>,
          <Button key="nao" variant="ghost" onClick={() => setConfirmando(false)}>
            Continuar gravando
          </Button>,
        ]}
      />
    </section>
  );
}
