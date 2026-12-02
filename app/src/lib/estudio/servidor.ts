import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { minhasCreators, type MinhaCreator } from "@/lib/auth/usuario";
import { COOKIE_CREATOR, escolherCreator } from "./creatorAtual";

/** Creator em uso neste pedido (lida uma vez por pedido). */
export const creatorAtual = cache(async (): Promise<MinhaCreator | null> => {
  const [lista, jar] = await Promise.all([minhasCreators(), cookies()]);
  return escolherCreator(lista, jar.get(COOKIE_CREATOR)?.value);
});
