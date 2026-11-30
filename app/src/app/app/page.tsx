import type { Metadata } from "next";

export const metadata: Metadata = { title: "Creator Staffy", robots: { index: false } };

// Área protegida pelo proxy (sem sessão vai para /entrar). As telas vêm no plano 07.
export default function AppPage() {
  return (
    <main style={{ padding: "var(--space-6)" }}>
      <h1 className="h1">Estúdio</h1>
      <p className="body">Em construção.</p>
    </main>
  );
}
