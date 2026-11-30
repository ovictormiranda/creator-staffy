import type { Metadata } from "next";
import { Card } from "@/design-system";

export const metadata: Metadata = {
  title: "Contato",
  description: "Fale com o Creator Staffy.",
};

const EMAIL = "suporte@creatorstaffy.com.br";

export default function Contato() {
  return (
    <main style={{ display: "grid", gap: "var(--space-6)", paddingTop: "var(--space-6)", maxWidth: 640 }}>
      <h1 className="h1">Fale com a gente</h1>
      <p className="body" style={{ fontSize: 18, lineHeight: "28px", color: "var(--text-2)" }}>
        Dúvidas, suporte ou quer testar o Creator Staffy? Escreva para a gente.
      </p>
      <Card>
        <div style={{ display: "grid", gap: "var(--space-3)", justifyItems: "start" }}>
          <p className="body" style={{ userSelect: "all", fontWeight: 600 }}>{EMAIL}</p>
          <a href={`mailto:${EMAIL}`} className="cs-btn cs-btn-accent cs-btn-auto">Escrever e-mail</a>
          <p className="body-sm" style={{ color: "var(--text-2)" }}>Respondemos em até 2 dias úteis.</p>
        </div>
      </Card>
    </main>
  );
}
