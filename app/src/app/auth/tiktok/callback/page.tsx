import type { Metadata } from "next";
import { CodigoRecebido } from "./CodigoRecebido";

export const metadata: Metadata = {
  title: "Autorização recebida",
  robots: { index: false, follow: false },
};

export default function CallbackTikTok() {
  return (
    <main style={{ display: "grid", gap: "var(--space-5)", padding: "var(--space-6) var(--space-4)", maxWidth: 640, margin: "0 auto" }}>
      <h1 className="h1">Autorização recebida</h1>
      <CodigoRecebido />
    </main>
  );
}
