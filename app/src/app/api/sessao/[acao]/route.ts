import { json } from "@/lib/http/pedido";
import { depsSessaoReais } from "@/lib/preparacao/deps";
import { ACOES_SESSAO, tratarSessao, type AcaoSessao } from "@/lib/preparacao/rotas";

export async function POST(req: Request, { params }: { params: Promise<{ acao: string }> }): Promise<Response> {
  const { acao } = await params;
  if (!ACOES_SESSAO.includes(acao as AcaoSessao)) return json(404, { erro: "nao_encontrado" });
  return tratarSessao(acao as AcaoSessao, req, depsSessaoReais());
}
