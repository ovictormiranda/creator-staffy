import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useImperativeHandle } from "react";
import { FormularioEntrar } from "./FormularioEntrar";

const reiniciar = vi.fn();
let falharCaptcha: (tipo: "script" | "desafio") => void = () => {};
vi.mock("./Turnstile", () => ({
  Turnstile: ({ onToken, onFalha, ref }: { onToken(t: string): void; onFalha(tipo: "script" | "desafio"): void; ref?: React.Ref<{ reiniciar(): void }> }) => {
    useImperativeHandle(ref, () => ({ reiniciar }));
    falharCaptcha = onFalha;
    return <button type="button" onClick={() => onToken("tok")}>captcha</button>;
  },
}));

const ENVIADO = "Se esse e-mail tiver acesso, enviamos um código de 8 dígitos.";
const MUITAS = "Muitas tentativas. Espere alguns minutos e tente de novo.";

function montar(resposta: { error: { code?: string; status?: number } | null } = { error: null }, status = 200) {
  const signInWithOtp = vi.fn(async () => resposta);
  const corpos: Record<number, object> = { 200: { ok: true }, 401: { erro: "otp_expired" }, 403: { erro: "captcha" }, 429: { erro: "muitas_tentativas" } };
  const enviarCodigo = vi.fn(async (_e: string, _c: string, _t: string) => new Response(JSON.stringify(corpos[status]), { status }));
  const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(<FormularioEntrar volta="/app/x" siteKey="k" cliente={{ auth: { signInWithOtp } }} enviarCodigo={enviarCodigo} />);
  return { signInWithOtp, enviarCodigo, usuario };
}

async function irParaCodigo(m: ReturnType<typeof montar>) {
  await m.usuario.type(screen.getByLabelText("E-mail"), " Vanessa@X.com ");
  await m.usuario.click(screen.getByRole("button", { name: "captcha" }));
  await m.usuario.click(screen.getByRole("button", { name: "Enviar código" }));
  await screen.findByLabelText("Código");
  // o captcha é reiniciado depois do pedido; o widget real emite um token novo sozinho
  await m.usuario.click(screen.getByRole("button", { name: "captcha" }));
}

const assign = vi.fn();
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  reiniciar.mockReset();
  assign.mockReset();
  vi.stubGlobal("location", { ...window.location, assign });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("só libera o envio depois do captcha, e pede o código com o e-mail normalizado", async () => {
  const m = montar();
  await m.usuario.type(screen.getByLabelText("E-mail"), " Vanessa@X.com ");
  expect(screen.getByRole("button", { name: "Enviar código" })).toBeDisabled();
  await m.usuario.click(screen.getByRole("button", { name: "captcha" }));
  await m.usuario.click(screen.getByRole("button", { name: "Enviar código" }));
  expect(m.signInWithOtp).toHaveBeenCalledWith({ email: "vanessa@x.com", options: { shouldCreateUser: false, captchaToken: "tok" } });
  expect(await screen.findByText(ENVIADO)).toBeTruthy();
});

it("e-mail sem conta mostra exatamente a mesma tela", async () => {
  const m = montar({ error: { code: "otp_disabled", status: 422 } });
  await irParaCodigo(m);
  expect(screen.getByText(ENVIADO)).toBeTruthy();
});

it("limite de envio fica no passo do e-mail com muitas tentativas", async () => {
  const m = montar({ error: { code: "over_email_send_rate_limit", status: 429 } });
  await m.usuario.type(screen.getByLabelText("E-mail"), "vanessa@x.com");
  await m.usuario.click(screen.getByRole("button", { name: "captcha" }));
  await m.usuario.click(screen.getByRole("button", { name: "Enviar código" }));
  expect(await screen.findByText(MUITAS)).toBeTruthy();
  expect(screen.queryByLabelText("Código")).toBeNull();
});

it("captcha recusado mostra a mensagem e recarrega o captcha", async () => {
  const m = montar({ error: { code: "captcha_failed", status: 400 } });
  await m.usuario.type(screen.getByLabelText("E-mail"), "vanessa@x.com");
  await m.usuario.click(screen.getByRole("button", { name: "captcha" }));
  await m.usuario.click(screen.getByRole("button", { name: "Enviar código" }));
  expect(await screen.findByText("A verificação de segurança falhou. Tente de novo.")).toBeTruthy();
  expect(reiniciar).toHaveBeenCalled();
});

it("captcha que não carrega avisa para recarregar a página", async () => {
  montar();
  act(() => falharCaptcha("script"));
  expect(await screen.findByText("Não foi possível carregar a verificação. Recarregue a página.")).toBeTruthy();
});

it("captcha que não passa oferece tentar de novo, e some quando o token chega", async () => {
  const m = montar();
  act(() => falharCaptcha("desafio"));
  expect(await screen.findByText("A verificação de segurança não passou. Toque em Tentar de novo.")).toBeTruthy();
  reiniciar.mockClear();
  await m.usuario.click(screen.getByRole("button", { name: "Tentar de novo" }));
  expect(reiniciar).toHaveBeenCalled();
  await m.usuario.click(screen.getByRole("button", { name: "captcha" }));
  expect(screen.queryByText(/não passou/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();
});

it("depois de 3 falhas do captcha sugere outro navegador", async () => {
  montar();
  act(() => {
    falharCaptcha("desafio");
    falharCaptcha("desafio");
    falharCaptcha("desafio");
  });
  expect(
    await screen.findByText("A verificação de segurança não passou. Toque em Tentar de novo ou abra em outro navegador, como o Safari."),
  ).toBeTruthy();
});

it("dois cliques rápidos fazem um pedido só (envio e código)", async () => {
  const m = montar();
  await m.usuario.type(screen.getByLabelText("E-mail"), "vanessa@x.com");
  await m.usuario.click(screen.getByRole("button", { name: "captcha" }));
  const enviar = screen.getByRole("button", { name: "Enviar código" });
  fireEvent.click(enviar);
  fireEvent.click(enviar);
  await screen.findByLabelText("Código");
  expect(m.signInWithOtp).toHaveBeenCalledTimes(1);
  await m.usuario.click(screen.getByRole("button", { name: "captcha" }));
  await m.usuario.type(screen.getByLabelText("Código"), "12345678");
  const entrar = screen.getByRole("button", { name: "Entrar" });
  fireEvent.click(entrar);
  fireEvent.click(entrar);
  await waitFor(() => expect(assign).toHaveBeenCalled());
  expect(m.enviarCodigo).toHaveBeenCalledTimes(1);
});

it("campo do código aceita colado com espaço e entra na página de volta", async () => {
  const m = montar();
  await irParaCodigo(m);
  const campo = screen.getByLabelText("Código");
  expect(campo.getAttribute("inputmode")).toBe("numeric");
  expect(campo.getAttribute("autocomplete")).toBe("one-time-code");
  await m.usuario.type(campo, "1234 5678");
  await m.usuario.click(screen.getByRole("button", { name: "Entrar" }));
  expect(m.enviarCodigo).toHaveBeenCalledWith("vanessa@x.com", "12345678", "tok");
  await waitFor(() => expect(assign).toHaveBeenCalledWith("/app/x"));
});

it("código errado e muitas tentativas na conferência", async () => {
  const m = montar({ error: null }, 401);
  await irParaCodigo(m);
  await m.usuario.type(screen.getByLabelText("Código"), "00000000");
  await m.usuario.click(screen.getByRole("button", { name: "Entrar" }));
  expect(await screen.findByText("Código errado ou vencido. Confira o e-mail ou peça um novo.")).toBeTruthy();
  expect(assign).not.toHaveBeenCalled();
});

it("429 na conferência mostra muitas tentativas", async () => {
  const m = montar({ error: null }, 429);
  await irParaCodigo(m);
  await m.usuario.type(screen.getByLabelText("Código"), "00000000");
  await m.usuario.click(screen.getByRole("button", { name: "Entrar" }));
  expect(await screen.findByText(MUITAS)).toBeTruthy();
});

it("reenviar só depois de 60 segundos, com novo captcha", async () => {
  const m = montar();
  await irParaCodigo(m);
  expect(screen.getByRole("button", { name: "Reenviar em 60 s" })).toBeDisabled();
  await act(async () => {
    vi.advanceTimersByTime(60_000);
  });
  const reenviar = screen.getByRole("button", { name: "Reenviar código" });
  expect(reenviar).toBeEnabled();
  await m.usuario.click(reenviar);
  expect(reiniciar).toHaveBeenCalled();
  await m.usuario.click(screen.getByRole("button", { name: "captcha" }));
  await waitFor(() => expect(m.signInWithOtp).toHaveBeenCalledTimes(2));
});

it("entrar espera o captcha, e captcha recusado na conferência recarrega", async () => {
  const m = montar({ error: null }, 403);
  await m.usuario.type(screen.getByLabelText("E-mail"), "vanessa@x.com");
  await m.usuario.click(screen.getByRole("button", { name: "captcha" }));
  await m.usuario.click(screen.getByRole("button", { name: "Enviar código" }));
  await screen.findByLabelText("Código");
  await m.usuario.type(screen.getByLabelText("Código"), "12345678");
  expect(screen.getByRole("button", { name: "Entrar" })).toBeDisabled();
  await m.usuario.click(screen.getByRole("button", { name: "captcha" }));
  reiniciar.mockClear();
  await m.usuario.click(screen.getByRole("button", { name: "Entrar" }));
  expect(await screen.findByText("A verificação de segurança falhou. Tente de novo.")).toBeTruthy();
  expect(reiniciar).toHaveBeenCalled();
});

it("usar outro e-mail volta ao começo e limpa o código", async () => {
  const m = montar();
  await irParaCodigo(m);
  await m.usuario.type(screen.getByLabelText("Código"), "12");
  await m.usuario.click(screen.getByRole("button", { name: "Usar outro e-mail" }));
  expect(screen.getByLabelText("E-mail")).toBeTruthy();
  expect(screen.queryByLabelText("Código")).toBeNull();
});

it("mostra a ajuda (spam e suporte) e só um botão de destaque", async () => {
  const m = montar();
  await irParaCodigo(m);
  expect(screen.getByText(/caixa de spam/)).toBeTruthy();
  expect(document.querySelector('a[href="mailto:suporte@creatorstaffy.com.br"]')).toBeTruthy();
  expect(document.querySelectorAll(".cs-btn-accent")).toHaveLength(1);
});
