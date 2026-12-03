import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { exigirUsuario } from "@/lib/auth/usuario";
import { TesteAparelho } from "./_componentes/TesteAparelho";
import "./aparelho.css";

export const metadata: Metadata = { title: "Testar meu aparelho", robots: { index: false, follow: false } };

async function Conteudo() {
  await exigirUsuario();
  return <TesteAparelho />;
}

export default function AparelhoPage() {
  return (
    <main className="app-pagina aparelho-pagina">
      <Link href="/app/mais" className="body-sm">
        Voltar para Mais
      </Link>
      <h1 className="h1">Testar meu aparelho</h1>
      <p className="body-sm aparelho-intro">
        Uns 2 minutos para saber como este aparelho grava pelo app. Faça no celular em que você grava, de preferência pelo app instalado na tela inicial.
      </p>
      <Suspense>
        <Conteudo />
      </Suspense>
    </main>
  );
}
