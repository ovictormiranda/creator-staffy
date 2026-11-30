import type { NextRequest } from "next/server";
import { atualizarSessao } from "@/lib/supabase/sessao";

export function proxy(req: NextRequest) {
  return atualizarSessao(req);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|fonts/|api/health).*)"],
};
