/** Cookies da sessão: só por HTTPS em produção, SameSite=Lax (protege contra pedidos forjados), valem no site todo. */
export function opcoesCookie(): {
  sameSite: "lax";
  secure: boolean;
  path: "/";
} {
  return {
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}
