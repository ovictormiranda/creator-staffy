import type { MinhaCreator } from "@/lib/auth/usuario";
import { BotaoSair } from "./BotaoSair";

/** O que aparece depois do login até as telas do Estúdio (planos 07b–07g). */
export function AreaMinima({ creators }: { creators: MinhaCreator[] }) {
  return (
    <main style={{ display: "grid", gap: "var(--space-5)", padding: "var(--space-8) var(--space-4)", maxWidth: 560, margin: "0 auto" }}>
      {creators.length > 0 ? (
        <>
          <h1 className="h1">Olá, {creators.map((c) => c.nome).join(" e ")}</h1>
          <p className="body">As telas do Estúdio chegam em breve.</p>
        </>
      ) : (
        <>
          <h1 className="h1">Quase lá</h1>
          <p className="body">
            Sua conta ainda não está ligada a nenhuma creator. Fale com{" "}
            <a href="mailto:suporte@creatorstaffy.com.br">suporte@creatorstaffy.com.br</a>.
          </p>
        </>
      )}
      <div>
        <BotaoSair />
      </div>
    </main>
  );
}
