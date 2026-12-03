import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { depsEspacoReais } from "@/lib/espaco/deps";
import { creatorAtual } from "@/lib/estudio/servidor";
import { LiberarEspaco } from "./_componentes/LiberarEspaco";

export const metadata: Metadata = { title: "Liberar espaço", robots: { index: false, follow: false } };

async function Conteudo() {
  await connection();
  const creator = await creatorAtual();
  if (!creator) notFound();
  const deps = depsEspacoReais();
  const [usadoBytes, brutos] = await Promise.all([deps.usado(), deps.liberaveis(creator.id)]);
  return <LiberarEspaco inicial={{ usadoBytes, limiteBytes: deps.limiteBytes, brutos }} podeApagar={creator.papel === "dona"} />;
}

export default function EspacoPage() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}
