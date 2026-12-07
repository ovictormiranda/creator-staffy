"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const ERROS: Record<string, string> = { data_invalida: "A data não pode ser depois de hoje." };

/** 16/24: manda uma ação da amostra e recarrega a página; guarda o erro para a tela mostrar. */
export function useAmostra() {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  async function enviar(corpo: unknown): Promise<boolean> {
    setEnviando(true);
    setErro("");
    try {
      const r = await fetch("/api/produtos/amostra", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
      if (!r.ok) {
        const { erro: e } = (await r.json().catch(() => ({}))) as { erro?: string };
        setErro(ERROS[e ?? ""] ?? "Não consegui salvar agora.");
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setErro("Não consegui salvar agora.");
      return false;
    } finally {
      setEnviando(false);
    }
  }
  return { enviar, enviando, erro, setErro };
}
