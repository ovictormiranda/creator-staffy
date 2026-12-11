// 26: a tela pede a conferência do roteiro.
import type { Conferencia } from "./conferencia";

export async function pedirConferencia(sessaoId: string, assinatura: string): Promise<{ ok: true; conferencia: Conferencia } | { ok: false; erro: string }> {
  try {
    const r = await fetch("/api/ia/conferir", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessaoId, assinatura }),
    });
    const corpo = (await r.json().catch(() => ({}))) as {
      conferencia?: Conferencia;
      erro?: string;
    };
    if (r.ok && corpo.conferencia) return { ok: true, conferencia: corpo.conferencia };
    return { ok: false, erro: corpo.erro ?? "erro" };
  } catch {
    return { ok: false, erro: "erro" };
  }
}

export const notaTexto = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
export const horaTexto = (ms: number) =>
  new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(ms));
