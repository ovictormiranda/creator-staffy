import { Cabecalho } from "./_componentes/Cabecalho";
import { Rodape } from "./_componentes/Rodape";

/** Moldura das páginas públicas: largura de leitura, cabeçalho e rodapé. */
export default function LayoutPublico({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ maxWidth: 1120, margin: "0 auto", padding: "0 var(--space-5)" }}>
      <Cabecalho />
      {children}
      <Rodape />
    </div>
  );
}
