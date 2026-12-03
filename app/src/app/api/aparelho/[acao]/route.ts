import { json } from "@/lib/http/pedido";
import { depsAparelhoReais } from "@/lib/aparelho/deps";
import { ACOES_APARELHO, tratarAparelho, type AcaoAparelho } from "@/lib/aparelho/rotas";

export async function POST(req: Request, { params }: { params: Promise<{ acao: string }> }): Promise<Response> {
  const { acao } = await params;
  if (!ACOES_APARELHO.includes(acao as AcaoAparelho)) return json(404, { erro: "nao_encontrado" });
  return tratarAparelho(acao as AcaoAparelho, req, depsAparelhoReais());
}
