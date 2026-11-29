"use client";

import { useState } from "react";
import { SegmentedControl } from "@/design-system";
import { SecaoAcoes } from "./_sections/acoes";
import { SecaoDados } from "./_sections/dados";
import { SecaoFeedback } from "./_sections/feedback";
import { SecaoFormularios } from "./_sections/formularios";
import { SecaoGamificacao } from "./_sections/gamificacao";
import { SecaoNavegacao } from "./_sections/navegacao";
import { SecaoProducao } from "./_sections/producao";

const LARGURAS: Record<string, number | null> = { iPhone: 390, iPad: 834, Desktop: 1280, Tela: null };

export function Mostruario() {
  const [largura, setLargura] = useState<number | null>(null);
  return (
    <main style={{ padding: "var(--space-6) var(--space-4)", display: "grid", gap: "var(--space-6)" }}>
      <header style={{ display: "grid", gap: "var(--space-3)" }}>
        <span className="eyebrow">Creator Staffy</span>
        <h1 className="display">
          <b>Design system,</b> todos os componentes.
        </h1>
        <div style={{ display: "flex", gap: "var(--space-4)", flexWrap: "wrap" }}>
          <SegmentedControl
            label="Tema"
            options={["Claro", "Escuro"]}
            onChange={(v) => document.documentElement.setAttribute("data-theme", v === "Escuro" ? "dark" : "light")}
          />
          <SegmentedControl label="Largura" options={Object.keys(LARGURAS)} defaultValue="Tela" onChange={(v) => setLargura(LARGURAS[v])} />
        </div>
      </header>
      <div style={{ overflowX: "auto" }}>
        <div
          data-moldura
          className="cs-frame"
          style={{ width: largura ? `${largura}px` : "100%", margin: "0 auto", padding: "var(--space-5)", border: "1px solid var(--line)", borderRadius: "var(--radius-lg)", background: "var(--ground)" }}
        >
          <SecaoAcoes />
          <SecaoDados />
          <SecaoNavegacao />
          <SecaoFormularios />
          <SecaoFeedback />
          <SecaoProducao />
          <SecaoGamificacao />
        </div>
      </div>
    </main>
  );
}
