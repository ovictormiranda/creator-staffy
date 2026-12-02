import { json } from "@/lib/http/pedido";
import { depsUploadReais } from "@/lib/upload/deps";
import { ACOES_UPLOAD, tratarUpload, type AcaoUpload } from "@/lib/upload/rotas";

export async function POST(req: Request, { params }: { params: Promise<{ acao: string }> }): Promise<Response> {
  const { acao } = await params;
  if (!ACOES_UPLOAD.includes(acao as AcaoUpload)) return json(404, { erro: "nao_encontrado" });
  return tratarUpload(acao as AcaoUpload, req, depsUploadReais());
}
