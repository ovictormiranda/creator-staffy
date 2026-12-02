import { depsMontagemReais } from "@/lib/preparacao/deps";
import { tratarProdutoNovo } from "@/lib/preparacao/montagem";

export async function POST(req: Request): Promise<Response> {
  return tratarProdutoNovo(req, depsMontagemReais());
}
