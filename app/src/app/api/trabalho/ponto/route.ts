import { depsPontoReais } from "@/lib/trabalho/deps";
import { tratarPonto } from "@/lib/trabalho/rotas";

export async function POST(req: Request): Promise<Response> {
  return tratarPonto(req, depsPontoReais());
}
