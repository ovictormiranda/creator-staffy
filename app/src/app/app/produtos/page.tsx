import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { creatorAtual } from "@/lib/estudio/servidor";
import { hojeLocal } from "@/lib/agenda/tempo";
import { principal, situacoesPorProduto } from "@/lib/produtos/amostras";
import { consultasAmostras, consultasProdutos } from "@/lib/produtos/consultas";
import { montarLista } from "@/lib/produtos/lista";
import { ProdutosCliente } from "./_componentes/ProdutosCliente";

export const metadata: Metadata = {
  title: "Produtos",
  robots: { index: false, follow: false },
};

async function Conteudo() {
  await connection();
  const creator = await creatorAtual();
  if (!creator)
    return (
      <main className="app-pagina">
        <p className="body">
          Sua conta ainda não está ligada a nenhuma creator.
        </p>
      </main>
    );
  const [d, am] = await Promise.all([consultasProdutos(creator.id), consultasAmostras(creator.id)]);
  const hoje = hojeLocal();
  // 24: com várias amostras, o produto mostra a mais urgente
  const situacoes = Object.fromEntries(
    Object.entries(situacoesPorProduto(am.amostras, am.entregas, hoje)).flatMap(([p, xs]) => {
      const x = principal(xs);
      return x ? [[p, x.situacao]] : [];
    }),
  );
  return (
    <main className="app-pagina">
      <ProdutosCliente
        produtos={montarLista(
          d.produtos,
          d.amostras,
          d.roteiros,
          d.resumos,
          d.capas,
          situacoes,
        )}
        podeEditar={creator.papel !== "mentora"}
      />
    </main>
  );
}

export default function ProdutosPage() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}
