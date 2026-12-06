import Link from "next/link";
import { Card } from "@/design-system";

const gb = (b: number) => `${(b / 1024 ** 3).toFixed(1).replace(".", ",")} GB`;

/** Mais: quanto do espaço de vídeos está em uso, com o caminho para liberar. */
export function CardEspaco({ usadoBytes, limiteBytes }: { usadoBytes: number; limiteBytes: number }) {
  return (
    <Card>
      <h2 className="h3">Espaço</h2>
      <p className="body-sm" style={{ color: "var(--text-2)", margin: "var(--space-2) 0 var(--space-3)" }}>
        {gb(usadoBytes)} de {gb(limiteBytes)}
      </p>
      <Link href="/app/espaco" className="cs-btn cs-btn-secondary">
        Liberar espaço
      </Link>
    </Card>
  );
}
