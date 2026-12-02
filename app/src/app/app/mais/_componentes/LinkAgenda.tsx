"use client";

import { useEffect, useState } from "react";
import { Button, Card } from "@/design-system";

/** Link de assinatura da agenda para o Google Agenda ou o Calendário do iPhone (só de ida). */
export function LinkAgenda({ tokenInicial }: { tokenInicial: string | null }) {
  const [token, setToken] = useState(tokenInicial);
  const [origem, setOrigem] = useState("");
  const [aviso, setAviso] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setOrigem(window.location.origin), 0);
    return () => clearTimeout(t);
  }, []);
  const url = token && origem ? `${origem}/api/agenda/feed/${token}.ics` : "";

  async function gerar() {
    setAviso("");
    const r = await fetch("/api/agenda/feed-token", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    if (!r.ok) return setAviso("Não deu para criar o link. Tente de novo.");
    setToken(((await r.json()) as { token: string }).token);
    setAviso(token ? "Link trocado. O antigo parou de funcionar." : "");
  }
  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setAviso("Link copiado.");
    } catch {
      setAviso("Não deu para copiar. Selecione o link e copie.");
    }
  }
  return (
    <Card>
      <h2 className="h3">Ver a agenda no Google ou no iPhone</h2>
      <p className="body-sm" style={{ color: "var(--text-2)", margin: "var(--space-2) 0 var(--space-3)" }}>
        Assine este link no calendário do celular. Ele mostra os seus compromissos e os da equipe, e se atualiza sozinho. Quem tiver o link vê a agenda: não compartilhe.
      </p>
      {url ? (
        <p className="body-sm" style={{ wordBreak: "break-all", margin: "0 0 var(--space-3)" }}>
          {url}
        </p>
      ) : null}
      <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
        {url ? (
          <Button size="auto" variant="primary" icon="copy" onClick={copiar}>
            Copiar link
          </Button>
        ) : null}
        <Button size="auto" onClick={gerar}>
          {token ? "Trocar link" : "Criar link"}
        </Button>
      </div>
      <p className="caption" style={{ marginTop: "var(--space-3)" }}>
        iPhone: Ajustes → Calendário → Contas → Adicionar Conta → Outra → Adicionar Calendário Assinado. Google Agenda (no computador): Outras agendas → Do URL.
      </p>
      {aviso ? (
        <p className="body-sm" role="status">
          {aviso}
        </p>
      ) : null}
    </Card>
  );
}
