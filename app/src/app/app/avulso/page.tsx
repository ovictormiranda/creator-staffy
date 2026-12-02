import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { consultasHoje } from "@/lib/estudio/consultas";
import { montarProdutos } from "@/lib/estudio/hoje";
import { creatorAtual } from "@/lib/estudio/servidor";
import { FormAvulso } from "../sessao/_componentes/FormAvulso";
import "../sessao/preparacao.css";

export const metadata: Metadata = { title: "Vídeo avulso", robots: { index: false, follow: false } };

async function Conteudo() {
  await connection();
  const creator = await creatorAtual();
  if (!creator) return null;
  if (creator.papel === "mentora") {
    return (
      <main className="app-pagina prep-pagina">
        <p className="body">O envio de vídeo avulso é feito por quem grava.</p>
      </main>
    );
  }
  const dados = await consultasHoje(creator.id);
  const produtos = montarProdutos(dados.produtos, dados.amostras, dados.sessoes, dados.videos).map((p) => ({ id: p.id, nome: p.nome }));
  return (
    <main className="app-pagina prep-pagina">
      <header className="prep-topo">
        <div>
          <h1 className="h2">Enviar vídeo avulso</h1>
          <p className="body-sm">Para um vídeo que você já gravou fora do roteiro. Ele é cortado, tratado e ganha headline, legenda e hashtags; depois volta para você revisar.</p>
        </div>
      </header>
      <FormAvulso produtos={produtos} />
    </main>
  );
}

export default function AvulsoPage() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}
