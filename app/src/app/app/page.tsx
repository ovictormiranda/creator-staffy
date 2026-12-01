import type { Metadata } from "next";
import { Suspense } from "react";
import { exigirUsuario, minhasCreators } from "@/lib/auth/usuario";
import { AreaMinima } from "./_componentes/AreaMinima";

export const metadata: Metadata = { title: "Estúdio", robots: { index: false, follow: false } };

async function Conteudo() {
  const [usuario, creators] = await Promise.all([exigirUsuario(), minhasCreators()]);
  return <AreaMinima email={usuario.email} creators={creators} />;
}

export default function AppPage() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}
