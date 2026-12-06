"use client";

import { usePathname, useRouter } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { NavSidebar, TabBar } from "@/design-system";
import type { IconName } from "@/design-system/components/Icon";

type Secao = "estudio" | "produtos" | "agenda" | "videos" | "mais";
const SECOES: { valor: Secao; rotulo: string; icone: IconName; rota: string }[] = [
  { valor: "estudio", rotulo: "Estúdio", icone: "home", rota: "/app" },
  { valor: "produtos", rotulo: "Produtos", icone: "bag", rota: "/app/produtos" },
  { valor: "agenda", rotulo: "Agenda", icone: "calendar", rota: "/app/agenda" },
  { valor: "videos", rotulo: "Acervo", icone: "video", rota: "/app/acervo" },
  { valor: "mais", rotulo: "Mais", icone: "more", rota: "/app/mais" },
];

export function secaoAtiva(rota: string): Secao {
  if (rota === "/app/videos" || rota.startsWith("/app/videos/")) return "videos"; // endereço antigo do Acervo
  if (rota === "/app/espaco" || rota.startsWith("/app/espaco/")) return "mais"; // Liberar espaço mora no Mais
  return SECOES.slice(1).find((s) => rota === s.rota || rota.startsWith(`${s.rota}/`))?.valor ?? "estudio";
}

function useIr() {
  const router = useRouter();
  return (s: Secao) => router.push(SECOES.find((x) => x.valor === s)!.rota);
}
function Lateral({ ativa }: { ativa: Secao | null }) {
  const ir = useIr();
  return (
    <NavSidebar
      collapse="auto"
      brand="Creator Staffy"
      className="app-casca-nav"
      sections={[{ items: SECOES.map((s) => ({ label: s.rotulo, icon: s.icone, active: s.valor === ativa, onClick: () => ir(s.valor) })) }]}
    />
  );
}
function Abas({ ativa }: { ativa: Secao | null }) {
  const ir = useIr();
  return (
    <TabBar
      responsive
      className="app-casca-abas"
      value={ativa ?? undefined}
      onChange={(v) => ir(v as Secao)}
      items={SECOES.map((s) => ({ value: s.valor, label: s.rotulo, icon: s.icone }))}
    />
  );
}
const ComRota = ({ como: Como }: { como: typeof Lateral }) => <Como ativa={secaoAtiva(usePathname() ?? "/app")} />;

/**
 * Navegação do app: barra lateral (iPad e desktop) e barra de abas embaixo (celular). A rota só existe na hora do
 * pedido em páginas com parâmetro (/app/sessao/[id]), então a parte que lê a rota fica dentro de Suspense.
 */
export function Casca({ children }: { children: ReactNode }) {
  return (
    <div className="cs-frame app-casca">
      <Suspense fallback={<Lateral ativa={null} />}>
        <ComRota como={Lateral} />
      </Suspense>
      <div className="app-casca-conteudo">{children}</div>
      <Suspense fallback={<Abas ativa={null} />}>
        <ComRota como={Abas} />
      </Suspense>
    </div>
  );
}
