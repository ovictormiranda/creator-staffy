// Cliente das ações da sessão ligadas ao bruto (lista, mandar para edição, tirar da lista).
import type { Nivel } from "@/lib/edicao/niveis";
import type { BrutoDaSessao } from "./rotas";

const post = (url: string, corpo: unknown) =>
  fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });

export async function listarBrutos(sessaoId: string): Promise<BrutoDaSessao[]> {
  const r = await post("/api/sessao/brutos", { id: sessaoId });
  if (!r.ok) throw new Error("brutos");
  return ((await r.json()) as { brutos?: BrutoDaSessao[] }).brutos ?? [];
}

export async function mandarParaEdicao(
  sessaoId: string,
  nivel: Nivel = "pro",
): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  try {
    const r = await post("/api/sessao/mandar", { id: sessaoId, nivel });
    if (r.ok) return { ok: true };
    if (r.status === 409)
      return {
        ok: false,
        mensagem: "Termine de enviar os arquivos antes de mandar.",
      };
  } catch {
    // cai na mensagem genérica
  }
  return {
    ok: false,
    mensagem: "Não consegui mandar agora. Confira a internet e tente de novo.",
  };
}

export async function tirarBruto(brutoId: string): Promise<void> {
  await post("/api/upload/cancelar", { brutoId });
}

/** 07c2: marca (ou desmarca) a tentativa boa do take no servidor. */
export async function marcarBoaNoServidor(
  brutoId: string,
  boa: boolean,
): Promise<void> {
  const r = await post("/api/sessao/boa", { brutoId, boa });
  if (!r.ok) throw new Error("boa");
}

/** 07c2: tentativa já enviada que ela descartou vai para a lixeira. */
export async function brutoParaLixeira(brutoId: string): Promise<void> {
  const r = await post("/api/sessao/lixeira", { brutoId });
  if (!r.ok && r.status !== 404) throw new Error("lixeira");
}

/** "2,0 GB", "350 MB" */
export function tamanhoLegivel(bytes: number): string {
  if (bytes >= 1024 ** 3)
    return `${(bytes / 1024 ** 3).toFixed(1).replace(".", ",")} GB`;
  return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
}
