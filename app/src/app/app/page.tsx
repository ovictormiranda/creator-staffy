import type { Metadata } from "next";
import { Suspense } from "react";
import { minhasCreators } from "@/lib/auth/usuario";
import { AreaMinima } from "./_componentes/AreaMinima";

export const metadata: Metadata = { title: "Estúdio", robots: { index: false, follow: false } };

async function Conteudo() {
  return <AreaMinima creators={await minhasCreators()} />;
}

export default function AppPage() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}
