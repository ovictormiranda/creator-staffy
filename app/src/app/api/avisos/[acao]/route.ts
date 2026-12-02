import { connection } from "next/server";
import { depsAvisosReais } from "@/lib/avisos/deps";
import { ACOES_AVISOS, tratarAvisos, type AcaoAvisos } from "@/lib/avisos/rotas";
import { json } from "@/lib/http/pedido";

export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ acao: string }> }): Promise<Response> {
  await connection();
  const { acao } = await params;
  if (!ACOES_AVISOS.includes(acao as AcaoAvisos)) return json(404, { erro: "nao_encontrado" });
  return tratarAvisos(acao as AcaoAvisos, req, depsAvisosReais());
}
