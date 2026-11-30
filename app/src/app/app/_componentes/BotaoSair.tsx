"use client";

import { useState } from "react";
import { Button } from "@/design-system";
import { criarClienteNavegador } from "@/lib/supabase/browser";

interface ClienteSair {
  auth: { signOut(opcoes: { scope: "local" }): Promise<{ error?: unknown } | void> };
}

/** Encerra a sessão só neste aparelho e volta para o login. Se não der, avisa: nunca finge que saiu. */
export function BotaoSair({ cliente }: { cliente?: ClienteSair }) {
  const [saindo, setSaindo] = useState(false);
  const [erro, setErro] = useState(false);
  async function sair() {
    setSaindo(true);
    setErro(false);
    try {
      const r = await (cliente ?? (criarClienteNavegador() as unknown as ClienteSair)).auth.signOut({ scope: "local" });
      if (r && r.error) throw r.error;
      window.location.assign("/entrar");
      return;
    } catch {
      setErro(true);
    }
    setSaindo(false);
  }
  return (
    <div style={{ display: "grid", gap: "var(--space-2)", justifyItems: "start" }}>
      <Button variant="secondary" size="auto" onClick={sair} disabled={saindo}>
        Sair
      </Button>
      {erro ? (
        <p className="body-sm" role="alert" style={{ color: "var(--danger)" }}>
          Não deu para sair. Confira a internet e tente de novo.
        </p>
      ) : null}
    </div>
  );
}
