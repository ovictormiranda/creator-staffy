import { json } from "@/lib/http/pedido";
import { depsOperadorReais } from "@/lib/operador/deps";
import { ACOES_OPERADOR, tratarOperador, type AcaoOperador } from "@/lib/operador/rotas";

export async function POST(req: Request, { params }: { params: Promise<{ acao: string }> }): Promise<Response> {
  const { acao } = await params;
  if (!ACOES_OPERADOR.includes(acao as AcaoOperador)) return json(404, { erro: "nao_encontrado" });
  return tratarOperador(acao as AcaoOperador, req, depsOperadorReais());
}
