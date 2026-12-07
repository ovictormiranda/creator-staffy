import { depsLixeiraReais } from "@/lib/lixeira/deps";
import { tratarLixeira } from "@/lib/lixeira/rotas";

export async function POST(req: Request): Promise<Response> {
  return tratarLixeira(req, depsLixeiraReais());
}
