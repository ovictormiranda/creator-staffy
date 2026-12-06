import { tratarAmostra } from "@/lib/produtos/amostraRota";
import { depsAmostraReais } from "@/lib/produtos/depsAmostra";

export async function POST(req: Request): Promise<Response> {
  return tratarAmostra(req, depsAmostraReais());
}
