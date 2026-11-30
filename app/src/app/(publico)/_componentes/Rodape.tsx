import Link from "next/link";

const linha: React.CSSProperties = { display: "flex", gap: "var(--space-5)", flexWrap: "wrap", alignItems: "center" };

export function Rodape() {
  return (
    <footer
      style={{ ...linha, justifyContent: "space-between", borderTop: "1px solid var(--line)", padding: "var(--space-6) 0", marginTop: "var(--space-8)" }}
    >
      <span className="caption" style={{ color: "var(--muted)" }}>© 2026 Miranda Labs</span>
      <nav aria-label="Rodapé" style={linha}>
        <Link href="/privacidade" className="body-sm">Privacidade</Link>
        <Link href="/termos" className="body-sm">Termos</Link>
        <Link href="/contato" className="body-sm">Contato</Link>
      </nav>
    </footer>
  );
}
