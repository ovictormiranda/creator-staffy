import { validarTurnstile } from "@/lib/auth/turnstile";
import { tratarVerificacao } from "@/lib/auth/verificar";
import { serverEnvParcial } from "@/lib/env.server";
import { childLogger } from "@/lib/logger";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function POST(req: Request): Promise<Response> {
  return tratarVerificacao(req, {
    async verificar(email, codigo) {
      const supabase = await criarClienteServidor();
      const { error } = await supabase.auth.verifyOtp({ email, token: codigo, type: "email" });
      return error ? { code: error.code } : null;
    },
    async permitir(chave, limite, janelaSegundos) {
      const { data, error } = await criarClienteAdmin().rpc("registrar_tentativa_login", {
        p_chave: chave,
        p_limite: limite,
        p_janela_segundos: janelaSegundos,
      });
      if (error) throw new Error("contador de tentativas indisponível");
      return data === true;
    },
    async validarCaptcha(token, ip) {
      const { TURNSTILE_SECRET_KEY } = serverEnvParcial(["TURNSTILE_SECRET_KEY"]);
      return validarTurnstile(token, ip, TURNSTILE_SECRET_KEY);
    },
    log: childLogger({ rota: "entrar/verificar" }),
  });
}
