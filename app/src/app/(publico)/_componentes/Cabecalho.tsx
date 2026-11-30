import Link from "next/link";

export function Cabecalho() {
  return (
    <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-4)", padding: "var(--space-5) 0" }}>
      <Link href="/" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, fontWeight: 700, fontSize: 18, color: "var(--ink)", textDecoration: "none" }}>
        Creator Staffy
      </Link>
      <nav aria-label="Principal">
        <Link href="/contato" className="cs-btn cs-btn-ghost cs-btn-auto">
          Contato
        </Link>
      </nav>
    </header>
  );
}
