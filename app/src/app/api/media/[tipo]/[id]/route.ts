import { depsMediaReais } from "@/lib/media/deps";
import { tratarMedia } from "@/lib/media/rota";

export async function GET(req: Request, { params }: { params: Promise<{ tipo: string; id: string }> }): Promise<Response> {
  const { tipo, id } = await params;
  return tratarMedia(req, tipo, id, depsMediaReais());
}
