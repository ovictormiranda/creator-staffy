import type { BrutoLiberavel } from "./rotas";

async function enviar<T>(acao: string, corpo: unknown): Promise<T> {
  const r = await fetch(`/api/espaco/${acao}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
  const dados = (await r.json().catch(() => ({}))) as T & { erro?: string };
  if (!r.ok)
    throw Object.assign(new Error(dados.erro ?? "erro"), { status: r.status });
  return dados;
}
export const listarEspaco = () =>
  enviar<{ usadoBytes: number; limiteBytes: number; brutos: BrutoLiberavel[] }>(
    "listar",
    {},
  );
export const liberarBrutos = async (ids: string[]) =>
  (await enviar<{ bytes: number }>("liberar", { ids })).bytes;
