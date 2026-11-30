import { Suspense, type ReactNode } from "react";
import { exigirUsuario } from "@/lib/auth/usuario";

async function Protegido({ children }: { children: ReactNode }) {
  await exigirUsuario();
  return <>{children}</>;
}

/** Toda página de /app confere a sessão no servidor (o proxy já redireciona; isto é a segunda trava). */
export default function LayoutApp({ children }: { children: ReactNode }) {
  return (
    <Suspense>
      <Protegido>{children}</Protegido>
    </Suspense>
  );
}
