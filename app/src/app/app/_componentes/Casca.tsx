"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { NavSidebar, TabBar } from "@/design-system";
import type { IconName } from "@/design-system/components/Icon";

type Secao = "estudio" | "agenda" | "videos" | "mais";
const SECOES: { valor: Secao; rotulo: string; icone: IconName; rota: string }[] = [
  { valor: "estudio", rotulo: "Estúdio", icone: "home", rota: "/app" },
  { valor: "agenda", rotulo: "Agenda", icone: "calendar", rota: "/app/agenda" },
  { valor: "videos", rotulo: "Vídeos", icone: "video", rota: "/app/videos" },
  { valor: "mais", rotulo: "Mais", icone: "more", rota: "/app/mais" },
];

export function secaoAtiva(rota: string): Secao {
  return SECOES.slice(1).find((s) => rota === s.rota || rota.startsWith(`${s.rota}/`))?.valor ?? "estudio";
}

/** Navegação do app: barra lateral (iPad e desktop) e barra de abas embaixo (celular). */
export function Casca({ children }: { children: ReactNode }) {
  const rota = usePathname() ?? "/app";
  const router = useRouter();
  const ativa = secaoAtiva(rota);
  const ir = (s: Secao) => router.push(SECOES.find((x) => x.valor === s)!.rota);
  return (
    <div className="cs-frame app-casca">
      <NavSidebar
        collapse="auto"
        brand="Creator Staffy"
        className="app-casca-nav"
        sections={[{ items: SECOES.map((s) => ({ label: s.rotulo, icon: s.icone, active: s.valor === ativa, onClick: () => ir(s.valor) })) }]}
      />
      <div className="app-casca-conteudo">{children}</div>
      <TabBar
        responsive
        className="app-casca-abas"
        value={ativa}
        onChange={(v) => ir(v as Secao)}
        items={SECOES.map((s) => ({ value: s.valor, label: s.rotulo, icon: s.icone }))}
      />
    </div>
  );
}
