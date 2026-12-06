"use client";

import { useState } from "react";
import { Button, Chip, SourceTag, TextArea, TextField } from "@/design-system";
import type { Acao } from "@/lib/preparacao/acoes";
import type { ItemGancho, Kind } from "@/lib/preparacao/tipos";

export interface ItemVisao {
  texto: string;
  headline?: string;
  acao?: string;
  tipo?: string;
  ref?: string;
  link?: string;
  origem?: string;
}
interface Props {
  kind: Kind;
  k: number;
  rotulo: string;
  item: ItemVisao;
  versao: number;
  versoes: number;
  podeEditar: boolean;
  despachar(a: Acao): string | undefined;
  /** Pede à IA e aplica; lança com a mensagem para a tela. */
  aoIa(): Promise<void>;
  aoAviso(m: string): void;
  grande?: boolean;
}

const fonte = (it: ItemVisao) => (it.origem === "ia" ? "ia" : it.origem === "editado" || it.origem === "escrito" ? "editado" : it.ref ? "ref" : "padrao");

/** Um gancho, módulo ou CTA: versões, trocar do banco, editar no lugar e Reescrever com o Staffy. */
export function ItemRoteiro({ kind, k, rotulo, item, versao, versoes, podeEditar, despachar, aoIa, aoAviso, grande }: Props) {
  const [editando, setEditando] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [v, setV] = useState({ texto: item.texto, headline: item.headline ?? "", acao: item.acao ?? "" });
  const gancho = kind === "ganchos";

  function abrirEdicao() {
    setV({ texto: item.texto, headline: item.headline ?? "", acao: item.acao ?? "" });
    setEditando(true);
  }
  function salvar() {
    const texto = v.texto.trim();
    if (texto) despachar({ t: "editar", kind, k, valores: gancho ? { texto, headline: v.headline.trim(), acao: v.acao.trim() } : { texto } });
    setEditando(false);
  }
  async function ia() {
    setGerando(true);
    try {
      await aoIa();
    } catch (e) {
      aoAviso(e instanceof Error ? e.message : "Não consegui gerar agora.");
    } finally {
      setGerando(false);
    }
  }
  const acao = (a: Acao) => {
    const m = despachar(a);
    if (m) aoAviso(m);
  };

  return (
    <article className={`prep-item${grande ? " prep-item-grande" : ""}`} aria-label={rotulo}>
      <div className="prep-item-tags">
        <Chip tone="outline">{rotulo}</Chip>
        {gancho && item.tipo ? <Chip>{item.tipo}</Chip> : null}
        <SourceTag source={fonte(item)} />
      </div>
      {editando ? (
        <div className="prep-item-edicao">
          <TextArea label="Fala" rows={gancho ? 3 : 2} value={v.texto} onChange={(e) => setV({ ...v, texto: e.target.value })} />
          {gancho ? (
            <>
              <TextField label="Headline na tela" value={v.headline} onChange={(e) => setV({ ...v, headline: e.target.value })} />
              <TextField label="Ação de câmera" value={v.acao} onChange={(e) => setV({ ...v, acao: e.target.value })} />
            </>
          ) : null}
          <div className="prep-item-acoes">
            <Button size="sm" onClick={salvar}>
              Salvar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditando(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="prep-item-texto">{item.texto}</p>
          {gancho && (item.headline || item.acao) ? (
            <p className="caption">
              {item.headline ? `Headline: ${item.headline}` : ""}
              {item.headline && item.acao ? " · " : ""}
              {item.acao ?? ""}
            </p>
          ) : null}
          {item.link ? (
            <a className="caption prep-item-link" href={item.link} target="_blank" rel="noreferrer">
              ver vídeo{item.ref ? ` (${item.ref})` : ""}
            </a>
          ) : null}
          {podeEditar ? (
            <div className="prep-item-acoes">
              <Button size="sm" variant="secondary" disabled={versao <= 1} onClick={() => acao({ t: "anterior", kind, k })}>
                Anterior
              </Button>
              <Button size="sm" variant="secondary" onClick={() => acao({ t: "trocar", kind, k })}>
                Outra versão
              </Button>
              <Button size="sm" variant="secondary" onClick={abrirEdicao}>
                Editar
              </Button>
              <Button size="sm" variant="secondary" disabled={gerando} onClick={ia}>
                {gerando ? "Reescrevendo…" : "Reescrever com o Staffy"}
              </Button>
              {versoes > 1 ? <span className="caption prep-item-versao">versão {versao} de {versoes}</span> : null}
            </div>
          ) : versoes > 1 ? (
            <span className="caption">versão {versao} de {versoes}</span>
          ) : null}
        </>
      )}
    </article>
  );
}

export const visaoGancho = (g: ItemGancho): ItemVisao => g;
