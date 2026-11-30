"use client";

import { useEffect, useState } from "react";
import { Button, Card } from "@/design-system";

interface Retorno {
  code: string | null;
  error: string | null;
}

/** Mostra o código que o TikTok devolveu na URL, para copiar à mão no ambiente de desenvolvimento. */
export function CodigoRecebido() {
  const [retorno, setRetorno] = useState<Retorno | null>(null);
  const [copia, setCopia] = useState<"nada" | "copiado" | "falhou">("nada");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Tira o código da barra de endereço (e do histórico) assim que ele é lido.
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a URL só existe no cliente; ler no render quebraria a hidratação.
    setRetorno({ code: params.get("code"), error: params.get("error_description") || params.get("error") });
  }, []);

  async function copiar() {
    if (!retorno?.code) return;
    try {
      await navigator.clipboard.writeText(retorno.code);
      setCopia("copiado");
    } catch {
      setCopia("falhou");
    }
  }

  return (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      {retorno &&
        (retorno.code ? (
          <Card>
            <div style={{ display: "grid", gap: "var(--space-3)", justifyItems: "start" }}>
              <p className="body-sm">Código de autorização:</p>
              <code className="body" style={{ wordBreak: "break-all", userSelect: "all" }}>{retorno.code}</code>
              <Button variant="primary" size="auto" icon={copia === "copiado" ? "check" : undefined} onClick={copiar}>
                {copia === "copiado" ? "Copiado" : "Copiar código"}
              </Button>
              <p className="body-sm" aria-live="polite">
                {copia === "copiado" && <span className="sr-only">Código copiado.</span>}
                {copia === "falhou" && "Não deu para copiar. Selecione o código e copie."}
              </p>
            </div>
          </Card>
        ) : (
          <Card>
            <div style={{ display: "grid", gap: "var(--space-2)" }}>
              <p className="body">Nenhum código recebido.</p>
              {retorno.error && <p className="body-sm" style={{ color: "var(--text-2)" }}>Erro: {retorno.error}</p>}
            </div>
          </Card>
        ))}
      <p className="body-sm" style={{ color: "var(--text-2)" }}>
        Página de desenvolvimento. O código expira em poucos minutos e só funciona junto com a chave secreta do app, que
        nunca fica neste site.
      </p>
    </div>
  );
}
