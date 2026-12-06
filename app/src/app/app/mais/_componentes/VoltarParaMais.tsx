import Link from "next/link";

/** Volta para a tela Mais: botão com contorno e 44 px de toque. */
export function VoltarParaMais() {
  return (
    <Link href="/app/mais" className="cs-btn cs-btn-secondary" style={{ justifySelf: "start", width: "fit-content" }}>
      Voltar para Mais
    </Link>
  );
}
