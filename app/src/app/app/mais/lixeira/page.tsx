import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { creatorAtual } from "@/lib/estudio/servidor";
import { criarClienteServidor } from "@/lib/supabase/server";
import { VoltarParaMais } from "../_componentes/VoltarParaMais";
import { Lixeira } from "./_componentes/Lixeira";
import "./lixeira.css";

export const metadata: Metadata = { title: "Lixeira", robots: { index: false, follow: false } };

async function Conteudo() {
  await connection();
  const creator = await creatorAtual();
  if (!creator) notFound();
  const { data } = await (await criarClienteServidor()).rpc("lixeira", { p_creator: creator.id });
  const itens = (data ?? []).map((x) => ({ tipo: x.tipo === "produto" ? ("produto" as const) : ("sessao" as const), id: x.id, nome: x.nome, excluidoEm: x.excluido_em }));
  return <Lixeira itens={itens} agoraIso={new Date().toISOString()} podeEditar={creator.papel !== "mentora"} />;
}

export default function LixeiraPage() {
  return (
    <main className="app-pagina">
      <VoltarParaMais />
      <h1 className="h1">Lixeira</h1>
      <p className="body-sm" style={{ color: "var(--text-2)" }}>
        O que você excluiu fica aqui por 30 dias. Depois disso sai de vez.
      </p>
      <Suspense>
        <Conteudo />
      </Suspense>
    </main>
  );
}
