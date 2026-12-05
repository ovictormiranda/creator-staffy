export type EtapaLogin = "envio" | "codigo";
export type ResultadoLogin =
  | { tipo: "seguir" }
  | { tipo: "erro"; mensagem: string; recarregarCaptcha?: boolean };
export interface ErroDeLogin {
  code?: string;
  status?: number;
  name?: string;
}

const MUITAS = "Muitas tentativas. Espere alguns minutos e tente de novo.";
const SEM_REDE = "Sem conexão. Confira a internet e tente de novo.";
const LIMITES = new Set([
  "over_email_send_rate_limit",
  "over_request_rate_limit",
  "muitas_tentativas",
]);
// Com o cadastro desligado, e-mail sem conta volta com um destes; a tela segue igual para não revelar a conta.
const SEM_CONTA = new Set(["otp_disabled", "signup_disabled"]);
const CODIGO_RUIM = new Set(["otp_expired", "invalid_credentials"]);

const erro = (mensagem: string, recarregarCaptcha?: boolean): ResultadoLogin =>
  recarregarCaptcha
    ? { tipo: "erro", mensagem, recarregarCaptcha }
    : { tipo: "erro", mensagem };

/** Traduz a resposta do Supabase (ou da nossa rota) no que a tela mostra. */
export function interpretarErro(
  e: ErroDeLogin | null,
  etapa: EtapaLogin,
): ResultadoLogin {
  if (!e) return { tipo: "seguir" };
  if (e.name === "AuthRetryableFetchError" || e.status === 0)
    return erro(SEM_REDE);
  if (e.code && LIMITES.has(e.code)) return erro(MUITAS);
  // "captcha_failed" vem do Supabase (pedido do código); "captcha", da nossa rota (conferência).
  if (e.code === "captcha_failed" || e.code === "captcha")
    return erro("A verificação de segurança falhou. Tente de novo.", true);
  if (etapa === "envio") {
    if (e.code && SEM_CONTA.has(e.code)) return { tipo: "seguir" };
    return erro("Não deu para enviar agora. Tente de novo em instantes.");
  }
  if (e.code && CODIGO_RUIM.has(e.code))
    return erro("Código errado ou vencido. Confira o e-mail ou peça um novo.");
  return erro("Não deu para conferir agora. Tente de novo em instantes.");
}
