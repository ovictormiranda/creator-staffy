"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card } from "@/design-system";
import { planejar } from "@/lib/planejamento/cliente";
import type { ItemPlanejado } from "@/lib/planejamento/passo";
import { LinhaArrastavel } from "./LinhaArrastavel";
import { ListaOrdenavel } from "./ListaOrdenavel";
import { SeletorProdutos } from "./SeletorProdutos";
import "./planejamento.css";

export type ItemPlanejamento = ItemPlanejado;

function Linha({ item }: { item: ItemPlanejamento }) {
  const p = item.passo;
  return (
    <div className="planej-linha">
      <span className="planej-nome">{item.nome}</span>
      {p.passo === "editando" ? (
        <span className="planej-selo caption">Em edição</span>
      ) : (
        <Link href={p.href} className={`cs-btn ${p.passo === "curadoria" ? "cs-btn-secondary" : "cs-btn-primary"} cs-btn-sm planej-passo`}>
          {p.rotulo}
        </Link>
      )}
    </div>
  );
}

/** 21: "O que vem a seguir" — uma lista só, sempre atual; o produto sai quando a revisão termina. */
export function Planejamento({ itens, produtos, podeEditar }: { itens: ItemPlanejamento[]; produtos: { id: string; nome: string }[]; podeEditar: boolean }) {
  const [lista, setLista] = useState(itens);
  const [seletor, setSeletor] = useState(false);
  const [erro, setErro] = useState("");
  // a página recarregou (router.refresh): a lista do servidor manda
  const [doServidor, setDoServidor] = useState(itens);
  if (doServidor !== itens) {
    setDoServidor(itens);
    setLista(itens);
  }

  async function mudar(nova: ItemPlanejamento[], pedido: Parameters<typeof planejar>[0]) {
    const antes = lista;
    setLista(nova);
    setErro("");
    if (!(await planejar(pedido))) {
      setLista(antes);
      setErro("Não consegui salvar. Tente de novo.");
    }
  }
  const reordenar = (ids: string[]) =>
    mudar(ids.map((id) => lista.find((x) => x.produtoId === id)!).filter(Boolean), { acao: "ordenar", produtoIds: ids });
  const remover = (id: string) => mudar(lista.filter((x) => x.produtoId !== id), { acao: "remover", produtoId: id });
  const adicionar = podeEditar ? (
    <Button variant="secondary" size="sm" icon="plus" onClick={() => setSeletor(true)}>
      Adicionar produtos
    </Button>
  ) : null;

  return (
    <Card as="section" aria-labelledby="planej-titulo" className="planej">
      <div className="planej-cabeca">
        <h2 id="planej-titulo" className="h3">
          O que vem a seguir
        </h2>
        {lista.length > 0 ? adicionar : null}
      </div>
      {lista.length === 0 ? (
        <div className="planej-vazio">
          <p className="body-sm">Nada planejado ainda.</p>
          {adicionar}
        </div>
      ) : (
        <ListaOrdenavel
          itens={lista}
          chave={(x) => x.produtoId}
          nome={(x) => x.nome}
          fixa={!podeEditar}
          aoReordenar={reordenar}
          render={(x) =>
            podeEditar ? (
              <LinhaArrastavel acao={{ rotulo: "Remover", icone: "trash", aoAcionar: () => remover(x.produtoId) }}>
                <Linha item={x} />
              </LinhaArrastavel>
            ) : (
              <Linha item={x} />
            )
          }
        />
      )}
      {erro ? (
        <p className="body-sm planej-erro" role="alert">
          {erro}
        </p>
      ) : null}
      {seletor ? <SeletorProdutos produtos={produtos} jaEstao={new Set(lista.map((x) => x.produtoId))} aoFechar={() => setSeletor(false)} /> : null}
    </Card>
  );
}
