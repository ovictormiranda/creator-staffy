// Chamadas da tela para /api/agenda/*. Erros viram mensagens curtas para a creator.
export async function chamarAgenda(
  acao: "criar" | "editar" | "apagar" | "marcar" | "adiar",
  corpo: unknown,
): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  try {
    const r = await fetch(`/api/agenda/${acao}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corpo),
    });
    if (r.ok) return { ok: true };
    const { erro } = (await r.json().catch(() => ({}))) as { erro?: string };
    const mensagens: Record<string, string> = {
      produto: "Escolha o produto da gravação.",
      horario: "O fim precisa ser depois do início.",
      sem_permissao: "Seu acesso é só de leitura.",
      nao_encontrado: "Esse compromisso não existe mais.",
    };
    return {
      ok: false,
      mensagem: mensagens[erro ?? ""] ?? "Não deu para salvar. Tente de novo.",
    };
  } catch {
    return { ok: false, mensagem: "Sem conexão. Tente de novo." };
  }
}
