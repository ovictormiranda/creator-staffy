import { tratarCuradoria } from "@/lib/produtos/curadoriaIa";
import { depsCuradoriaReais } from "@/lib/produtos/depsCuradoria";

// a geração roda depois da resposta (after) e pode levar até ~100 s com fotos
export const maxDuration = 120;

export async function POST(req: Request): Promise<Response> {
  return tratarCuradoria(req, depsCuradoriaReais());
}
