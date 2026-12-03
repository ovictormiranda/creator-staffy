import { depsEspacoReais } from "@/lib/espaco/deps";
import { ACOES_ESPACO, tratarEspaco, type AcaoEspaco } from "@/lib/espaco/rotas";
import { json } from "@/lib/http/pedido";

export async function POST(req: Request, { params }: { params: Promise<{ acao: string }> }): Promise<Response> {
  const { acao } = await params;
  if (!ACOES_ESPACO.includes(acao as AcaoEspaco)) return json(404, { erro: "nao_encontrado" });
  return tratarEspaco(acao as AcaoEspaco, req, depsEspacoReais());
}
