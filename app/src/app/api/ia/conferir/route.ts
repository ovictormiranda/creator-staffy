import { depsConferirReais } from "@/lib/conferencia/deps";
import { tratarConferir } from "@/lib/conferencia/rotas";

// 26: duas chamadas de IA em sequência (avaliar e sugerir)
export const maxDuration = 120;

export async function POST(req: Request): Promise<Response> {
  return tratarConferir(req, depsConferirReais());
}
