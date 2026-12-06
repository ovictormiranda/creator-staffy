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
      <details className="agenda-passos" style={{ marginTop: "var(--space-3)" }}>
        <summary className="body-sm">Como assinar</summary>
        <p className="caption" style={{ margin: "var(--space-2) 0 var(--space-1)" }}>No iPhone</p>
        <ol className="body-sm" style={{ margin: 0, paddingLeft: "1.4em" }}>
          <li>Copie o link acima.</li>
          <li>Abra Ajustes e toque em Calendário.</li>
          <li>Toque em Contas, depois em Adicionar Conta e em Outra.</li>
          <li>Toque em Adicionar Calendário Assinado e cole o link.</li>
        </ol>
        <p className="caption" style={{ margin: "var(--space-3) 0 var(--space-1)" }}>No Google Agenda (no computador)</p>
        <ol className="body-sm" style={{ margin: 0, paddingLeft: "1.4em" }}>
          <li>Em Outras agendas, toque no mais.</li>
          <li>Escolha Do URL e cole o link.</li>
        </ol>
      </details>
      {aviso ? (
        <p className="body-sm" role="status">
          {aviso}
        </p>
      ) : null}
    </Card>
  );
}
