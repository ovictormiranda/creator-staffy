"use client";

import { ProdutoNovo } from "../../sessao/_componentes/ProdutoNovo";

/** "+ Novo" da aba Produtos: o mesmo formulário da agenda; criado, abre a página do produto. */
export function NovoProduto({
  produtos,
  ir,
}: {
  produtos: { id: string; nome: string }[];
  ir(rota: string): void;
}) {
  return (
    <ProdutoNovo
      produtos={produtos}
      aoCriar={(p) => ir(`/app/produtos/${p.id}${p.fotosFalharam ? `?fotos_falharam=${p.fotosFalharam}` : ""}`)}
      aoCancelar={() => ir("/app/produtos")}
    />
  );
}
