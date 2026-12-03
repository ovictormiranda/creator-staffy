import { json } from "@/lib/http/pedido";
import { depsVideosReais } from "@/lib/revisao/deps";
import { ACOES_VIDEOS, tratarVideos, type AcaoVideos } from "@/lib/revisao/rotas";

export async function POST(req: Request, { params }: { params: Promise<{ acao: string }> }): Promise<Response> {
  const { acao } = await params;
  if (!ACOES_VIDEOS.includes(acao as AcaoVideos)) return json(404, { erro: "nao_encontrado" });
  return tratarVideos(acao as AcaoVideos, req, depsVideosReais());
}
