import Link from "next/link";

const linha: React.CSSProperties = { display: "flex", gap: "var(--space-5)", flexWrap: "wrap", alignItems: "center" };
/** Alvo de toque de 44 px (Review Focus 1). */
const alvo: React.CSSProperties = { display: "inline-flex", alignItems: "center", minHeight: 44 };

export function Rodape() {
  return (
    <footer
      style={{ ...linha, justifyContent: "space-between", borderTop: "1px solid var(--line)", padding: "var(--space-6) 0", marginTop: "var(--space-8)" }}
    >
      <span className="caption" style={{ color: "var(--muted)" }}>© 2026 Miranda Labs</span>
      <nav aria-label="Rodapé" style={linha}>
        <Link href="/privacidade" className="body-sm" style={alvo}>Privacidade</Link>
        <Link href="/termos" className="body-sm" style={alvo}>Termos</Link>
        <Link href="/contato" className="body-sm" style={alvo}>Contato</Link>
      </nav>
    </footer>
  );
}
