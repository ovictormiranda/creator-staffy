import type { ReactNode } from "react";

export interface SecaoLegal {
  titulo: string;
  corpo: ReactNode;
}

/** Âncora estável a partir do título: minúsculas, sem acento, hífens. */
export function ancora(titulo: string): string {
  return titulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Moldura de leitura das páginas legais: título, data, sumário e seções com âncora. */
export function TextoLegal({ titulo, atualizadoEm, secoes }: { titulo: string; atualizadoEm: string; secoes: SecaoLegal[] }) {
  return (
    <main className="cs-legal" style={{ display: "grid", gap: "var(--space-6)", paddingTop: "var(--space-6)", maxWidth: 720 }}>
      <header style={{ display: "grid", gap: "var(--space-2)" }}>
        <h1 className="h1">{titulo}</h1>
        <p className="body-sm" style={{ color: "var(--text-2)" }}>Atualizado em {atualizadoEm}</p>
      </header>
      <nav aria-label="Sumário">
        <ol className="body-sm" style={{ margin: 0, paddingLeft: "var(--space-5)", display: "grid", gap: "var(--space-1)" }}>
          {secoes.map((s) => (
            <li key={s.titulo}>
              <a href={`#${ancora(s.titulo)}`}>{s.titulo}</a>
            </li>
          ))}
        </ol>
      </nav>
      {secoes.map((s) => (
        <section key={s.titulo} style={{ display: "grid", gap: "var(--space-3)" }} className="body">
          <h2 id={ancora(s.titulo)} className="h3" style={{ scrollMarginTop: "var(--space-6)" }}>{s.titulo}</h2>
          {s.corpo}
        </section>
      ))}
    </main>
  );
}
