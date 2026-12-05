import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { creatorAtual } from "@/lib/estudio/servidor";
import { consultasProdutos } from "@/lib/produtos/consultas";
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
  const d = await consultasProdutos(creator.id);
  return (
    <main className="app-pagina">
      <ProdutosCliente
        produtos={montarLista(
          d.produtos,
          d.amostras,
          d.roteiros,
          d.resumos,
          d.capas,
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
