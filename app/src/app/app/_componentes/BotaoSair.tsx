"use client";

import { useState } from "react";
import { Button } from "@/design-system";
import { criarClienteNavegador } from "@/lib/supabase/browser";

interface ClienteSair {
  auth: { signOut(opcoes: { scope: "local" }): Promise<{ error?: unknown } | void> };
}

/** Encerra a sessão só neste aparelho e volta para o login. Se não der, avisa: nunca finge que saiu. */
/** Tira a inscrição de avisos deste aparelho (para não avisar a rotina de quem saiu para quem entrar depois). */
async function desligarAvisosDoAparelho() {
  if (!("serviceWorker" in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await fetch("/api/avisos/cancelar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
  await sub.unsubscribe();
}

export function BotaoSair({ cliente, desligarAvisos = desligarAvisosDoAparelho }: { cliente?: ClienteSair; desligarAvisos?: () => Promise<void> }) {
  const [saindo, setSaindo] = useState(false);
  const [erro, setErro] = useState(false);
  async function sair() {
    setSaindo(true);
    setErro(false);
    await desligarAvisos().catch(() => {});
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
