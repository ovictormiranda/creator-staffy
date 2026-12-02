"use client";

import { useState } from "react";
import { Button, TextArea } from "@/design-system";
import type { Acao } from "@/lib/preparacao/acoes";
import type { Sessao } from "@/lib/preparacao/tipos";
import { ItemRoteiro } from "./ItemRoteiro";

interface Props {
  sessao: Sessao;
  podeEditar: boolean;
  despachar(a: Acao): string | undefined;
  aoIa(k: number | null): Promise<void>;
  aoAviso(m: string): void;
  minimo: number;
}

/** Módulos de corpo: marcar o que entra, trocar/editar/IA em cada um, escrever ou pedir um novo. */
export function BlocoCorpo({ sessao, podeEditar, despachar, aoIa, aoAviso, minimo }: Props) {
  const [escrevendo, setEscrevendo] = useState(false);
  const [novo, setNovo] = useState("");
  const [gerando, setGerando] = useState(false);
  const corpo = sessao.mod_sel.filter((i) => !sessao.modulos[i]?.obrig).length;

  async function iaNovo() {
    setGerando(true);
    try {
      await aoIa(null);
    } catch (e) {
      aoAviso(e instanceof Error ? e.message : "Não consegui gerar agora.");
    } finally {
      setGerando(false);
    }
  }

  return (
    <div className="prep-corpo">
      <p className={`caption prep-corpo-conta${corpo < minimo ? " prep-falta" : ""}`}>
        {corpo} de no mínimo {minimo} módulos de corpo · tamanhos sempre entra
      </p>
      <ul className="prep-modulos">
        {sessao.modulos.map((m, i) => {
          const usado = sessao.mod_sel.includes(i);
          const versoes = m.hist?.length ?? 1;
          return (
            <li key={i} className={usado ? "prep-modulo-on" : undefined}>
              <button
                type="button"
                className="prep-modulo-marca"
                aria-pressed={usado}
                aria-label={`Usar ${m.texto.split(":")[0].replace(/\s*\(obrigatório\)/i, "")}`}
                disabled={!podeEditar || m.obrig}
                onClick={() => {
                  const r = despachar({ t: "modulo", i });
                  if (r) aoAviso(r);
                }}
              >
                {usado ? "✓" : ""}
              </button>
              <ItemRoteiro
                kind="modulos"
                k={i}
                rotulo={m.obrig ? "Tamanhos" : `M${i + 1}`}
                item={{ texto: m.texto, origem: m.origem ?? m.hist?.[m.i ?? 0]?.origem }}
                versao={(m.i ?? 0) + 1}
                versoes={versoes}
                podeEditar={podeEditar && usado}
                despachar={despachar}
                aoIa={() => aoIa(i)}
                aoAviso={aoAviso}
              />
            </li>
          );
        })}
      </ul>
      {podeEditar ? (
        escrevendo ? (
          <div className="prep-item-edicao">
            <TextArea label="Novo módulo" rows={2} placeholder='Atributo: "fala"' value={novo} onChange={(e) => setNovo(e.target.value)} />
            <div className="prep-item-acoes">
              <Button
                size="sm"
                onClick={() => {
                  despachar({ t: "novoModulo", texto: novo });
                  setNovo("");
                  setEscrevendo(false);
                }}
              >
                Adicionar
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEscrevendo(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <div className="prep-item-acoes">
            <Button size="sm" variant="secondary" onClick={() => setEscrevendo(true)}>
              Escrever um módulo
            </Button>
            <Button size="sm" variant="secondary" disabled={gerando} onClick={iaNovo}>
              {gerando ? "Gerando…" : "✨ Adicionar com IA"}
            </Button>
          </div>
        )
      ) : null}
    </div>
  );
}
