"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card, IconButton, Toast } from "@/design-system";
import { planejar } from "@/lib/planejamento/cliente";
import type { ItemPlanejado } from "@/lib/planejamento/passo";
import { LinhaArrastavel } from "./LinhaArrastavel";
import { ListaOrdenavel } from "./ListaOrdenavel";
import { SeletorProdutos } from "./SeletorProdutos";
import "./planejamento.css";

export type ItemPlanejamento = ItemPlanejado;

function Linha({ item, aoRemover }: { item: ItemPlanejamento; aoRemover?: () => void }) {
  const p = item.passo;
  return (
    <div className="planej-linha">
      <span className="planej-foto" aria-hidden="true">
        {item.foto ? (
          // eslint-disable-next-line @next/next/no-img-element -- link temporário do R2 (redireciona), sem otimização do Next
          <img src={item.foto} alt="" loading="lazy" />
        ) : (
          item.nome.slice(0, 1)
        )}
      </span>
      <span className="planej-nome">{item.nome}</span>
      {aoRemover ? <IconButton icon="trash" label={`Remover ${item.nome}`} size="auto" className="planej-remover" onClick={aoRemover} /> : null}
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

  const [desfazer, setDesfazer] = useState<{ id: string; lista: ItemPlanejamento[] } | null>(null);

  async function mudar(nova: ItemPlanejamento[], pedido: Parameters<typeof planejar>[0]): Promise<boolean> {
    const antes = lista;
    setLista(nova);
    setErro("");
    setDesfazer(null);
    if (await planejar(pedido)) return true;
    setLista(antes);
    setErro("Não consegui salvar. Tente de novo.");
    return false;
  }
  const reordenar = (ids: string[]) =>
    mudar(ids.map((id) => lista.find((x) => x.id === id)!).filter(Boolean), { acao: "ordenar", itemIds: ids });
  async function remover(id: string) {
    const antes = lista;
    if (await mudar(lista.filter((x) => x.id !== id), { acao: "remover", itemId: id })) setDesfazer({ id, lista: antes });
  }
  async function voltar(d: { id: string; lista: ItemPlanejamento[] }) {
    setDesfazer(null);
    setLista(d.lista);
    const item = d.lista.find((x) => x.id === d.id);
    const ok =
      !!item &&
      (await planejar({ acao: "voltar", itemId: item.id, produtoId: item.produtoId, sessaoId: item.sessaoId })) &&
      (await planejar({ acao: "ordenar", itemIds: d.lista.map((x) => x.id) }));
    if (!ok) setErro("Não consegui devolver. Adicione de novo pelo botão.");
  }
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
          chave={(x) => x.id}
          nome={(x) => x.nome}
          fixa={!podeEditar}
          aoReordenar={reordenar}
          render={(x) =>
            podeEditar ? (
              <LinhaArrastavel acao={{ rotulo: "Remover", icone: "trash", aoAcionar: () => void remover(x.id) }}>
                <Linha item={x} aoRemover={() => void remover(x.id)} />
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
      {desfazer ? (
        <div className="aviso-fixo">
          <Toast tone="info" message="Saiu do planejamento." action="Desfazer" onAction={() => void voltar(desfazer)} onClose={() => setDesfazer(null)} />
        </div>
      ) : null}
      {seletor ? <SeletorProdutos produtos={produtos} jaEstao={new Set(lista.map((x) => x.produtoId))} aoFechar={() => setSeletor(false)} /> : null}
    </Card>
  );
}
