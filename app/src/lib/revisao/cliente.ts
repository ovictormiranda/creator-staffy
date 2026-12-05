import type { Campo, EventoTexto, Slot } from "./regras";

async function enviar<T = { ok: true }>(
  acao: string,
  corpo: unknown,
  keepalive = false,
): Promise<T> {
  const r = await fetch(`/api/videos/${acao}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
    keepalive,
  });
  const dados = (await r.json().catch(() => ({}))) as T & { erro?: string };
  if (!r.ok)
    throw Object.assign(new Error(dados.erro ?? "erro"), { status: r.status });
  return dados;
}

export const salvarRevisao = (
  videoId: string,
  status: "aprovado" | "reprovado" | "pendente",
  tempoMs: number,
  motivo?: string,
) =>
  enviar("revisar", {
    videoId,
    status,
    tempoMs,
    ...(motivo ? { motivo } : {}),
  });
export const salvarTextos = (
  videoId: string,
  campo: Campo,
  slot: Slot,
  evento?: Omit<EventoTexto, "campo">,
) => enviar("textos", { videoId, campo, slot, ...(evento ? { evento } : {}) });
export const postar = (videoIds: string[], dia: string | null) =>
  enviar<{ mudaram: number }>("postar", { videoIds, dia });
export const iniciarRevisao = (sessaoId: string) =>
  enviar("iniciar", { sessaoId });
export const concluirRevisao = (sessaoId: string) =>
  enviar("concluir", { sessaoId });
export const pedirIA = async (videoId: string, campo: Campo) =>
  (await enviar<{ texto: string }>("ia", { videoId, campo })).texto;
/** Cronômetro da revisão: pausa ao sair da tela (keepalive, para chegar mesmo com a aba fechando). */
export const pausarRevisao = (sessaoId: string, pausar: boolean) =>
  enviar("pausa", { sessaoId, pausar }, true);
