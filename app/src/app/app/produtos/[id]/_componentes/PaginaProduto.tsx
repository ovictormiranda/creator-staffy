"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Chip } from "@/design-system";
import type { PaginaProduto as Dados } from "@/lib/produtos/pagina";
import { EditarProduto } from "./EditarProduto";
import { FaixaEtapa } from "./FaixaEtapa";
import { FotosProduto } from "./FotosProduto";
import { principal } from "@/lib/produtos/amostras";
import { SeloAmostra } from "../../_componentes/SeloAmostra";
import { useExclusao } from "../../../_componentes/useExclusao";
import { SecaoAmostra, type DadosAmostras } from "./SecaoAmostra";
import { SecaoBrutosEdicoes } from "./SecaoBrutosEdicoes";
import { SecaoCuradoria } from "./SecaoCuradoria";
import "./produto.css";

interface Props {
  produto: { id: string; nome: string; nicho: string; cores?: string[] };
  pagina: Dados;
  podeEditar: boolean;
  /** 11: fotos que não subiram no cadastro (vem do endereço) */
  fotosFalharam: number;
  /** 16: prazo da amostra (opcional para quem chama sem ela). */
  amostra?: DadosAmostras;
}

/** Tudo de um produto num lugar só: marcas, etapa, placar, curadoria, brutos, edições e textos. */
export function PaginaProduto({ produto, pagina, podeEditar, fotosFalharam, amostra }: Props) {
  const router = useRouter();
  const exclusao = useExclusao();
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
            {(() => {
              const x = amostra ? principal(amostra.amostras) : null;
              return x && (x.situacao.estado === "contando" || x.situacao.estado === "vencido") ? <SeloAmostra situacao={x.situacao} /> : null;
            })()}
            {pagina.marcas.gravado ? (
              <Chip tone="outline">Gravado</Chip>
            ) : null}
            {podeEditar ? (
              <Button
                size="auto"
                variant="secondary"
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
      <FotosProduto produtoId={produto.id} fotos={pagina.fotos} podeEditar={podeEditar} falharam={fotosFalharam} />
      {amostra ? <SecaoAmostra dados={amostra} podeEditar={podeEditar} /> : null}
      <FaixaEtapa etapa={pagina.etapa} />
      <SecaoCuradoria
        produtoId={produto.id}
        curadoria={pagina.curadoria}
        abrirHref={pagina.abrirCuradoriaHref}
        podeEditar={podeEditar}
      />
      <SecaoBrutosEdicoes pagina={pagina} podeEditar={podeEditar} />
      {podeEditar ? (
        <div className="produto-excluir">
          <button
            type="button"
            className="cs-btn cs-btn-secondary cs-btn-auto cs-btn-perigo"
            onClick={() => exclusao.pedir({ tipo: "produto", id: produto.id, nome: produto.nome, depois: () => router.push("/app/produtos") })}
          >
            Excluir produto
          </button>
        </div>
      ) : null}
      {exclusao.elementos}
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
