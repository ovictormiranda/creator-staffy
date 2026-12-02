"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { minhasCreators } from "@/lib/auth/usuario";
import { COOKIE_CREATOR } from "@/lib/estudio/creatorAtual";
import { opcoesCookie } from "@/lib/supabase/cookies";

/** Troca a creator em uso (só para uma de que a pessoa é membro). */
export async function trocarCreator(dados: FormData) {
  const id = String(dados.get("creator") ?? "");
  const lista = await minhasCreators();
  if (lista.some((c) => c.id === id)) {
    (await cookies()).set(COOKIE_CREATOR, id, { ...opcoesCookie(), httpOnly: true, maxAge: 60 * 60 * 24 * 365 });
  }
  redirect("/app");
}
