import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env.public";
import { opcoesCookie } from "./cookies";
import { caminhoDeVolta } from "@/lib/auth/volta";

type CookieParaGravar = {
  name: string;
  value: string;
  options?: Record<string, unknown>;
};
interface ClienteDeSessao {
  auth: { getUser: () => Promise<{ data: { user: unknown } }> };
}
export type FabricaDeCliente = (
  req: NextRequest,
  cookies: {
    getAll: () => { name: string; value: string }[];
    setAll: (lista: CookieParaGravar[]) => void;
  },
) => ClienteDeSessao;

const fabricaPadrao: FabricaDeCliente = (_req, cookies) => {
  const env = publicEnv();
  return createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies,
      cookieOptions: opcoesCookie(),
    },
  );
};

const ehAreaDoApp = (caminho: string) =>
  caminho === "/app" || caminho.startsWith("/app/");

/**
 * Renova a sessão do Supabase a cada pedido e protege /app: sem usuário, vai para /entrar?volta=…
 * Qualquer falha (Supabase fora do ar, configuração ausente) conta como "sem usuário".
 */
export async function atualizarSessao(
  req: NextRequest,
  fabrica: FabricaDeCliente = fabricaPadrao,
): Promise<NextResponse> {
  let resposta = NextResponse.next({ request: req });
  let usuario: unknown = null;
  try {
    const cliente = fabrica(req, {
      getAll: () => req.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => req.cookies.set(name, value));
        resposta = NextResponse.next({ request: req });
        lista.forEach(({ name, value, options }) =>
          resposta.cookies.set(name, value, options),
        );
      },
    });
    usuario = (await cliente.auth.getUser()).data.user;
  } catch {
    usuario = null;
  }

  const { pathname, search } = req.nextUrl;
  if (!usuario && ehAreaDoApp(pathname)) {
    const destino = new URL("/entrar", req.url);
    destino.searchParams.set("volta", pathname + search);
    return NextResponse.redirect(destino);
  }
  if (usuario && pathname === "/entrar") {
    const destino = NextResponse.redirect(
      new URL(caminhoDeVolta(req.nextUrl.searchParams.get("volta")), req.url),
    );
    // A sessão pode ter acabado de ser renovada (o token antigo já foi trocado): os cookies novos vão junto.
    resposta.cookies.getAll().forEach((c) => destino.cookies.set(c));
    return destino;
  }
  return resposta;
}
