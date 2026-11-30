import type { Metadata } from "next";

export const metadata: Metadata = { title: "Entrar · Creator Staffy", robots: { index: false } };

// Tela real de login (código por e-mail) no plano 07a.
export default function EntrarPage() {
  return (
    <main style={{ padding: "var(--space-6)" }}>
      <h1 className="h1">Entrar</h1>
      <p className="body">Em construção.</p>
    </main>
  );
}
