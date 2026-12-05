import { depsMontagemReais } from "@/lib/preparacao/deps";
import { tratarEditarProduto } from "@/lib/preparacao/montagem";

export async function POST(req: Request): Promise<Response> {
  return tratarEditarProduto(req, depsMontagemReais());
}
