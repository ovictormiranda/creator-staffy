"use client";

import { useState } from "react";
import { Button, Chip } from "@/design-system";
import type { PaginaProduto as Dados } from "@/lib/produtos/pagina";
import { EditarProduto } from "./EditarProduto";
import { FaixaEtapa } from "./FaixaEtapa";
import { SecaoBrutosEdicoes } from "./SecaoBrutosEdicoes";
import { SecaoCuradoria } from "./SecaoCuradoria";
import "./produto.css";

interface Props {
  produto: { id: string; nome: string; nicho: string };
  pagina: Dados;
  podeEditar: boolean;
}

/** Tudo de um produto num lugar só: marcas, etapa, placar, curadoria, brutos, edições e textos. */
export function PaginaProduto({ produto, pagina, podeEditar }: Props) {
  const [editando, setEditando] = useState(false);
  const { cabecalho: c, placar: p } = pagina;
  return (
    <>
      <header className="produto-cabecalho">
        <span className="produto-foto">
          {c.fotoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- link temporário do R2 (redireciona), sem otimização do Next
            <img src={c.fotoUrl} alt="" />
          ) : (
            <span aria-hidden>{c.nome.slice(0, 1)}</span>
          )}
        </span>
        <div className="produto-titulo">
          <h1 className="h1">{c.nome}</h1>
          <p className="caption">
            {[c.nicho, `desde ${c.desde}`].filter(Boolean).join(" · ")}
          </p>
          <div className="produto-marcas">
            {pagina.marcas.tenho ? <Chip tone="outline">✓ Tenho</Chip> : null}
            {pagina.marcas.gravado ? (
              <Chip tone="outline">✓ Gravado</Chip>
            ) : null}
            {podeEditar ? (
              <Button
                size="auto"
                variant="ghost"
                onClick={() => setEditando(true)}
              >
                Editar
              </Button>
            ) : null}
          </div>
        </div>
      </header>
      {p.produzidos > 0 ? (
        <p className="body produto-placar">{`${p.produzidos} produzidos · ${p.aprovados} aprovados · ${p.postados} postados · faltam postar ${p.faltam}`}</p>
      ) : null}
      <FaixaEtapa etapa={pagina.etapa} />
      <SecaoCuradoria
        produtoId={produto.id}
        curadoria={pagina.curadoria}
        abrirHref={pagina.abrirCuradoriaHref}
        podeEditar={podeEditar}
      />
      <SecaoBrutosEdicoes pagina={pagina} podeEditar={podeEditar} />
      {podeEditar ? (
        <EditarProduto
          produto={produto}
          aberto={editando}
          aoFechar={() => setEditando(false)}
        />
      ) : null}
    </>
  );
}
