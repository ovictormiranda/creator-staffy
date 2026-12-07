import { depsPlanejamentoReais } from "@/lib/planejamento/deps";
import { tratarPlanejamento } from "@/lib/planejamento/rotas";

export async function POST(req: Request): Promise<Response> {
  return tratarPlanejamento(req, depsPlanejamentoReais());
}
