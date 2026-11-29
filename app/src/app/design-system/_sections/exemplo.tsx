/** Moldura de um exemplo no mostruário: marca o componente mostrado (usado nos testes). */
export function Exemplo({ nome, children }: { nome: string; children: React.ReactNode }) {
  return (
    <figure data-ds-example={nome} style={{ margin: 0, display: "grid", gap: "var(--space-2)" }}>
      <figcaption className="caption" style={{ color: "var(--muted)" }}>{nome}</figcaption>
      {children}
    </figure>
  );
}

export function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section style={{ display: "grid", gap: "var(--space-5)", marginBottom: "var(--space-7)" }}>
      <h2 className="h1">{titulo}</h2>
      <div style={{ display: "grid", gap: "var(--space-5)" }}>{children}</div>
    </section>
  );
}

export const linha: React.CSSProperties = { display: "flex", gap: "var(--space-3)", flexWrap: "wrap", alignItems: "center" };
