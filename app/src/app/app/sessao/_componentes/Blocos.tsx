"use client";

import { useState } from "react";
import { Button } from "@/design-system";
import { GANCHO_BRANCO, type Acao, type Contexto } from "@/lib/preparacao/acoes";
import { NM, atual, corpoDe } from "@/lib/preparacao/regras";
import type { Kind, Sessao } from "@/lib/preparacao/tipos";
import { Bloco } from "./Bloco";
import { BlocoCorpo } from "./BlocoCorpo";
import { FormatosExtras } from "./FormatosExtras";
import { GanchosCartao } from "./GanchosCartao";
import { pedirItem } from "./ia";
import { ItemRoteiro } from "./ItemRoteiro";
import type { BlocoId } from "./Preparacao";

interface Props {
  sessao: Sessao;
  ctx: Contexto;
  podeEditar: boolean;
  despachar(a: Acao): string | undefined;
  aberto: BlocoId | null;
  aoAbrir(b: BlocoId | null): void;
  aoAviso(m: string): void;
}

const TIPO_IA = { ganchos: "gancho", ctas: "cta", modulos: "modulo" } as const;

/** Ganchos, Corpo, CTAs e Formatos extras, fechados até ela abrir. */
export function Blocos({ sessao, ctx, podeEditar, despachar, aberto, aoAbrir, aoAviso }: Props) {
  const [umPorVez, setUmPorVez] = useState(false);
  const alternar = (b: BlocoId) => aoAbrir(aberto === b ? null : b);
  const ia = (kind: Kind) => async (k: number | null) => {
    const item = await pedirItem(TIPO_IA[kind], sessao.id);
    despachar({ t: "ia", kind, k, item });
  };

  const atuais = sessao.ganchos.map((sl) => atual(sl));
  const brancos = atuais.filter((g) => g.texto === GANCHO_BRANCO).length;
  const editados = atuais.filter((g) => g.origem === "editado").length;
  const C = corpoDe(sessao);
  const corpo = sessao.mod_sel.filter((i) => !sessao.modulos[i]?.obrig).length;
  const formatos = (ctx.roteiro.formatos ?? []).filter((f) => ctx.curadoria.formatos[f.k]);

  const gancho = (k: number, grande = false) => {
    const sl = sessao.ganchos[k];
    return (
      <ItemRoteiro
        key={`g${k}`}
        kind="ganchos"
        k={k}
        rotulo={`G${k + 1}`}
        item={atual(sl)}
        versao={sl.i + 1}
        versoes={sl.hist.length}
        podeEditar={podeEditar}
        despachar={despachar}
        aoIa={() => ia("ganchos")(k)}
        aoAviso={aoAviso}
        grande={grande}
      />
    );
  };

  return (
    <div className="prep-blocos">
      <Bloco
        titulo="Ganchos"
        resumo={`${sessao.ganchos.length} ganchos${editados ? ` · ${editados} editados por você` : ""}${brancos ? ` · ${brancos} em branco` : ""}`}
        estado={brancos ? "falta" : "ok"}
        aberto={aberto === "ganchos"}
        aoAlternar={() => alternar("ganchos")}
      >
        {umPorVez ? (
          <GanchosCartao total={sessao.ganchos.length} cartao={(i) => gancho(i, true)} aoSair={() => setUmPorVez(false)} />
        ) : (
          <>
            <Button size="sm" variant="secondary" onClick={() => setUmPorVez(true)}>
              Um por vez
            </Button>
            <div className="prep-lista">{sessao.ganchos.map((_, k) => gancho(k))}</div>
            {(sessao.gextra ?? []).length ? (
              <p className="caption">Ganchos extras dos formatos: {(sessao.gextra ?? []).map((g) => `“${g.texto}”`).join(", ")}</p>
            ) : null}
          </>
        )}
      </Bloco>

      <Bloco
        titulo="Corpo"
        resumo={`${corpo} de no mínimo ${C.mods} · tamanhos sempre entra`}
        estado={corpo >= C.mods && sessao.mod_sel.length >= NM ? "ok" : "falta"}
        aberto={aberto === "corpo"}
        aoAlternar={() => alternar("corpo")}
      >
        <BlocoCorpo sessao={sessao} podeEditar={podeEditar} despachar={despachar} aoIa={ia("modulos")} aoAviso={aoAviso} minimo={C.mods} />
      </Bloco>

      <Bloco titulo="CTAs" resumo={`${sessao.ctas.length} prontos`} estado="ok" aberto={aberto === "ctas"} aoAlternar={() => alternar("ctas")}>
        <div className="prep-lista">
          {sessao.ctas.map((sl, k) => (
            <ItemRoteiro
              key={`c${k}`}
              kind="ctas"
              k={k}
              rotulo={`CTA${k + 1}`}
              item={atual(sl)}
              versao={sl.i + 1}
              versoes={sl.hist.length}
              podeEditar={podeEditar}
              despachar={despachar}
              aoIa={() => ia("ctas")(k)}
              aoAviso={aoAviso}
            />
          ))}
        </div>
      </Bloco>

      {formatos.length ? (
        <Bloco
          titulo="Formatos extras"
          resumo={`${formatos.length} ${formatos.length === 1 ? "sugestão" : "sugestões"} da curadoria`}
          estado="extra"
          aberto={aberto === "formatos"}
          aoAlternar={() => alternar("formatos")}
        >
          <FormatosExtras sessao={sessao} ctx={ctx} podeEditar={podeEditar} despachar={despachar} aoAviso={aoAviso} />
        </Bloco>
      ) : null}
    </div>
  );
}
