import type { MinhaCreator } from "@/lib/auth/usuario";

export const COOKIE_CREATOR = "cs-creator";

/** Creator em uso: a do cookie, se a pessoa ainda for membro; senão a primeira em que é dona; senão a primeira. */
export function escolherCreator(
  creators: MinhaCreator[],
  cookie: string | undefined,
): MinhaCreator | null {
  return (
    creators.find((c) => c.id === cookie) ??
    creators.find((c) => c.papel === "dona") ??
    creators[0] ??
    null
  );
}
