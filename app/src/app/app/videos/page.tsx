import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { creatorAtual } from "@/lib/estudio/servidor";
import { videosDaCreator } from "@/lib/revisao/consultas";
import { diaDoPost } from "@/lib/revisao/regras";
import { Videos } from "./_componentes/Videos";

export const metadata: Metadata = { title: "Vídeos", robots: { index: false, follow: false } };

async function Conteudo() {
  await connection();
  const creator = await creatorAtual();
  if (!creator) notFound();
  const grupos = await videosDaCreator(creator.id);
  return <Videos grupos={grupos} podeEditar={creator.papel !== "mentora"} hoje={diaDoPost(new Date().toISOString())} />;
}

export default function VideosPage() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}
