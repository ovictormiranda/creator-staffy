import { json } from "@/lib/http/pedido";
import { depsIaReais } from "@/lib/ia/deps";
import { TIPOS_IA, tratarIa, type TipoIa } from "@/lib/ia/rotas";

// o roteiro inteiro pode levar até ~45 s no modelo mais forte
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ tipo: string }> }): Promise<Response> {
  const { tipo } = await params;
  if (!TIPOS_IA.includes(tipo as TipoIa)) return json(404, { erro: "nao_encontrado" });
  return tratarIa(tipo as TipoIa, req, depsIaReais());
}
