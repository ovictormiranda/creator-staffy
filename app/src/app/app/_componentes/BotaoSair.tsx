"use client";

import { useState } from "react";
import { Button } from "@/design-system";
import { criarClienteNavegador } from "@/lib/supabase/browser";

interface ClienteSair {
  auth: { signOut(opcoes: { scope: "local" }): Promise<unknown> };
}

/** Encerra a sessão só neste aparelho e volta para o login. */
export function BotaoSair({ cliente }: { cliente?: ClienteSair }) {
  const [saindo, setSaindo] = useState(false);
  async function sair() {
    setSaindo(true);
    try {
      await (cliente ?? (criarClienteNavegador() as unknown as ClienteSair)).auth.signOut({ scope: "local" });
    } catch {
      // Sem rede: o servidor não renova a sessão sem os cookies; segue para o login de qualquer jeito.
    }
    window.location.assign("/entrar");
  }
  return (
    <Button variant="secondary" size="auto" onClick={sair} disabled={saindo}>
      Sair
    </Button>
  );
}
