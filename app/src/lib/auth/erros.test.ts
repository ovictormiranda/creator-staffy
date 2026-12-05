import { interpretarErro } from "./erros";

const MUITAS = "Muitas tentativas. Espere alguns minutos e tente de novo.";
const SEM_REDE = "Sem conexão. Confira a internet e tente de novo.";

describe("no envio do código", () => {
  it("sem erro, e-mail sem conta e cadastro desligado seguem igual (não revela conta)", () => {
    expect(interpretarErro(null, "envio")).toEqual({ tipo: "seguir" });
    expect(
      interpretarErro({ code: "otp_disabled", status: 422 }, "envio"),
    ).toEqual({ tipo: "seguir" });
    expect(
      interpretarErro({ code: "signup_disabled", status: 422 }, "envio"),
    ).toEqual({ tipo: "seguir" });
  });

  it("limites viram muitas tentativas", () => {
    expect(
      interpretarErro(
        { code: "over_email_send_rate_limit", status: 429 },
        "envio",
      ),
    ).toEqual({ tipo: "erro", mensagem: MUITAS });
    expect(
      interpretarErro(
        { code: "over_request_rate_limit", status: 429 },
        "envio",
      ),
    ).toEqual({ tipo: "erro", mensagem: MUITAS });
  });

  it("captcha recusado pede para tentar de novo e recarrega o captcha", () => {
    expect(
      interpretarErro({ code: "captcha_failed", status: 400 }, "envio"),
    ).toEqual({
      tipo: "erro",
      mensagem: "A verificação de segurança falhou. Tente de novo.",
      recarregarCaptcha: true,
    });
  });

  it("sem rede", () => {
    expect(
      interpretarErro({ name: "AuthRetryableFetchError" }, "envio"),
    ).toEqual({ tipo: "erro", mensagem: SEM_REDE });
    expect(interpretarErro({ status: 0 }, "envio")).toEqual({
      tipo: "erro",
      mensagem: SEM_REDE,
    });
  });

  it("qualquer outro erro", () => {
    expect(
      interpretarErro({ code: "unexpected_failure", status: 500 }, "envio"),
    ).toEqual({
      tipo: "erro",
      mensagem: "Não deu para enviar agora. Tente de novo em instantes.",
    });
  });
});

describe("na conferência do código", () => {
  it("código errado ou vencido", () => {
    const esperado = {
      tipo: "erro",
      mensagem: "Código errado ou vencido. Confira o e-mail ou peça um novo.",
    };
    expect(interpretarErro({ code: "otp_expired" }, "codigo")).toEqual(
      esperado,
    );
    expect(interpretarErro({ code: "invalid_credentials" }, "codigo")).toEqual(
      esperado,
    );
  });

  it("muitas tentativas (nossas ou do Supabase) e sem rede", () => {
    expect(interpretarErro({ code: "muitas_tentativas" }, "codigo")).toEqual({
      tipo: "erro",
      mensagem: MUITAS,
    });
    expect(
      interpretarErro({ code: "over_request_rate_limit" }, "codigo"),
    ).toEqual({ tipo: "erro", mensagem: MUITAS });
    expect(interpretarErro({ status: 0 }, "codigo")).toEqual({
      tipo: "erro",
      mensagem: SEM_REDE,
    });
  });

  it("captcha recusado na conferência recarrega o captcha", () => {
    expect(interpretarErro({ code: "captcha", status: 403 }, "codigo")).toEqual(
      {
        tipo: "erro",
        mensagem: "A verificação de segurança falhou. Tente de novo.",
        recarregarCaptcha: true,
      },
    );
  });

  it("sem erro segue", () => {
    expect(interpretarErro(null, "codigo")).toEqual({ tipo: "seguir" });
  });
});
