"use client";

import { Button } from "@/design-system";
import { ROTULO_CRITERIO, type Conferencia, type Sugestao } from "@/lib/conferencia/conferencia";
import { notaTexto } from "@/lib/conferencia/cliente";
import type { Kind } from "@/lib/preparacao/tipos";
import "./conferencia.css";

const NOME: Record<Kind, string> = {
  ganchos: "Gancho",
  modulos: "Módulo",
  ctas: "CTA",
};
const rotulo = (kind: Kind, k: number | null) => (k === null ? "Módulo novo" : `${NOME[kind]} ${k + 1}`);
const ESTADO: Record<Sugestao["estado"], string> = {
  aberta: "",
  aceita: "Aceita",
  recusada: "Recusada",
};

/** 26: resultado da conferência — nota com justificativa, critérios e sugestões para aceitar ou recusar. */
export function ConferenciaPainel({ c, podeEditar, aoDecidir }: { c: Conferencia; podeEditar: boolean; aoDecidir(id: string, aceitar: boolean): void }) {
  return (
    <div className="conf">
      <div className="conf-nota">
        <span className="conf-nota-num">{notaTexto(c.nota)}</span>
        <span className="caption">de 10</span>
      </div>
      <p className="body">{c.justificativa}</p>
      <ul className="conf-criterios">
        {c.criterios.map((x) => (
          <li key={x.chave}>
            <b>{ROTULO_CRITERIO[x.chave]}</b> <span className="conf-crit-nota">{notaTexto(x.nota)}</span>
            <span className="caption">{x.frase}</span>
          </li>
        ))}
      </ul>
      {c.variedade ? <p className="conf-aviso body-sm">{c.variedade}</p> : null}
      {c.parcial ? (
        <>
          <p className="body-sm">O Staffy achou estes pontos, mas as sugestões não vieram desta vez. Confira de novo daqui a pouco.</p>
          <ul className="conf-problemas">
            {c.problemas.map((p) => (
              <li key={`${p.kind}-${p.k}`}>
                <b>{rotulo(p.kind, p.k)}</b> <span>{p.problema}</span>
              </li>
            ))}
          </ul>
        </>
      ) : c.sugestoes.length ? (
        <>
          <h3 className="h3">Sugestões</h3>
          <ul className="conf-sugestoes">
            {c.sugestoes.map((s) => (
              <li key={s.id}>
                <div className={`conf-sug conf-sug-${s.estado}`}>
                  <div className="conf-sug-topo">
                    <b>{rotulo(s.kind, s.k)}</b>
                    {s.ganho ? <span className="conf-ganho caption">Mais sobe a nota</span> : null}
                    {s.estado !== "aberta" ? <span className="caption">{ESTADO[s.estado]}</span> : null}
                  </div>
                  {s.atual ? <p className="conf-antes body-sm">{s.atual}</p> : null}
                  <p className="conf-depois body">{s.texto}</p>
                  <p className="caption">{s.porque}</p>
                  {podeEditar && s.estado === "aberta" ? (
                    <div className="prep-plano-botoes">
                      <Button size="auto" variant="primary" onClick={() => aoDecidir(s.id, true)}>
                        Aceitar
                      </Button>
                      <Button size="auto" variant="secondary" onClick={() => aoDecidir(s.id, false)}>
                        Recusar
                      </Button>
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="body-sm">Nada para ajustar. Pode gravar.</p>
      )}
    </div>
  );
}
