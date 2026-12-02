import { depsMontagemReais } from "@/lib/preparacao/deps";
import { tratarMontar } from "@/lib/preparacao/montagem";

export async function POST(req: Request): Promise<Response> {
  return tratarMontar(req, depsMontagemReais());
}
