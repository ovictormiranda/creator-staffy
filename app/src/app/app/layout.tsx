import { Suspense, type ReactNode } from "react";
import { exigirUsuario } from "@/lib/auth/usuario";
import { Casca } from "./_componentes/Casca";
import "./app.css";

async function Protegido({ children }: { children: ReactNode }) {
  await exigirUsuario();
  return <>{children}</>;
}

/** Toda página de /app confere a sessão no servidor (o proxy já redireciona; isto é a segunda trava). */
export default function LayoutApp({ children }: { children: ReactNode }) {
  return (
    <Casca>
      <Suspense>
        <Protegido>{children}</Protegido>
      </Suspense>
    </Casca>
  );
}
