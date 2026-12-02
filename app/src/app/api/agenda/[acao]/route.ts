import { depsAgendaReais } from "@/lib/agenda/deps";
import { ACOES_AGENDA, tratarAgenda, type AcaoAgenda } from "@/lib/agenda/rotas";
import { json } from "@/lib/http/pedido";

export async function POST(req: Request, { params }: { params: Promise<{ acao: string }> }): Promise<Response> {
  const { acao } = await params;
  if (!ACOES_AGENDA.includes(acao as AcaoAgenda)) return json(404, { erro: "nao_encontrado" });
  return tratarAgenda(acao as AcaoAgenda, req, depsAgendaReais());
}
