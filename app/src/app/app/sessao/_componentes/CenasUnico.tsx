"use client";

import { useState } from "react";
import { Button, TextArea } from "@/design-system";
import type { Acao, Contexto } from "@/lib/preparacao/acoes";
import type { Sessao } from "@/lib/preparacao/tipos";

interface Props {
  sessao: Sessao;
  ctx: Contexto;
  podeEditar: boolean;
  despachar(a: Acao): string | undefined;
}

/** Vídeo único: formato, como gravar e as cenas editáveis, depois o mesmo roteiro para consultar. */
export function CenasUnico({ sessao, ctx, podeEditar, despachar }: Props) {
  const [editando, setEditando] = useState<number | null>(null);
  const [texto, setTexto] = useState("");
  const F = ctx.curadoria.formatos[String(sessao.formato ?? "")];
  const beats = sessao.beats ?? [];
  const total = beats.reduce((s, b) => s + (b.seg ?? 0), 0);
  return (
    <section className="envio">
      <h2 className="h2">{sessao.formato_nome ?? F?.nome ?? "Vídeo único"}</h2>
      {F?.desc ? <p className="body-sm">{F.desc}</p> : null}
      {F?.como ? (
        <div>
          <h3 className="label">Como gravar</h3>
          <p className="body-sm">{F.como}</p>
        </div>
      ) : null}
      <h3 className="label">Roteiro{total ? ` (~${total} s)` : ""}</h3>
      <ol className="unico-cenas">
        {beats.map((b, i) => (
          <li key={i}>
            <b>{b.cena}</b>
            {b.seg ? <span className="caption"> (~{b.seg} s)</span> : null}
            {editando === i ? (
              <div className="prep-item-edicao">
                <TextArea label={`Cena ${i + 1}`} rows={2} value={texto} onChange={(e) => setTexto(e.target.value)} />
                <div className="prep-item-acoes">
                  <Button size="sm" onClick={() => (despachar({ t: "cena", i, texto }), setEditando(null))}>
                    Salvar
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditando(null)}>
                    Cancelar
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <p className="body-sm">{b.o_que}</p>
                {podeEditar ? (
                  <Button size="sm" variant="secondary" onClick={() => (setTexto(b.o_que), setEditando(i))}>
                    Editar
                  </Button>
                ) : null}
              </>
            )}
          </li>
        ))}
      </ol>
      {podeEditar ? (
        <Button
          variant="accent"
          size="auto"
          block
          onClick={() => {
            despachar({ t: "finalizar", agora: Date.now() });
            despachar({ t: "gravar", agora: Date.now() });
          }}
        >
          Começar a gravar
        </Button>
      ) : null}
    </section>
  );
}
