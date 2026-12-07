// 20: chamadas da tela para a lixeira.
export type ResultadoLixeira = "ok" | "andando" | "produto_na_lixeira" | "nada" | "erro";

export async function lixeira(acao: "excluir" | "restaurar", tipo: "produto" | "sessao", id: string): Promise<ResultadoLixeira> {
  try {
    const r = await fetch("/api/lixeira", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ acao, tipo, id }) });
    if (r.ok) return "ok";
    const erro = ((await r.json().catch(() => ({}))) as { erro?: string }).erro;
    return erro === "edicao_andando" ? "andando" : erro === "produto_na_lixeira" ? "produto_na_lixeira" : r.status === 404 ? "nada" : "erro";
  } catch {
    return "erro";
  }
}
