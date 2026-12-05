import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { creatorAtual } from "@/lib/estudio/servidor";
import { criarClienteServidor } from "@/lib/supabase/server";
import { NovoProdutoRota } from "../_componentes/NovoProdutoRota";

export const metadata: Metadata = {
  title: "Produto novo",
  robots: { index: false, follow: false },
};

async function Conteudo() {
  await connection();
  const creator = await creatorAtual();
  if (!creator || creator.papel === "mentora") {
    return (
      <main className="app-pagina">
        <p className="body">Quem cadastra os produtos é quem grava.</p>
      </main>
    );
  }
  const { data } = await (
    await criarClienteServidor()
  )
    .from("produtos")
    .select("id, nome")
    .eq("creator_id", creator.id)
    .eq("is_teste", false)
    .is("deleted_at", null);
  return (
    <main className="app-pagina">
      <h1 className="h1">Produto novo</h1>
      <NovoProdutoRota produtos={data ?? []} />
    </main>
  );
}

export default function NovoProdutoPage() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}
