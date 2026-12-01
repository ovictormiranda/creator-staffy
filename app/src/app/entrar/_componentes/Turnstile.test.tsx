import { render, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { Turnstile, type TurnstileRef } from "./Turnstile";

type Opcoes = { sitekey: string; callback(t: string): void; "expired-callback"(): void; "error-callback"(codigo?: string): boolean | void };

function instalarTurnstileFalso() {
  const api = {
    opcoes: undefined as Opcoes | undefined,
    render: vi.fn((_el: HTMLElement, o: Opcoes) => {
      api.opcoes = o;
      return "w1";
    }),
    reset: vi.fn(),
    remove: vi.fn(),
  };
  (window as unknown as { turnstile?: typeof api }).turnstile = api;
  return api;
}

afterEach(() => {
  delete (window as unknown as { turnstile?: unknown }).turnstile;
  document.head.querySelectorAll("script[data-turnstile]").forEach((s) => s.remove());
});

it("renderiza com a chave do site e repassa o token", async () => {
  const api = instalarTurnstileFalso();
  const onToken = vi.fn();
  render(<Turnstile siteKey="1x00000000000000000000AA" onToken={onToken} onExpirar={vi.fn()} onFalha={vi.fn()} />);
  await waitFor(() => expect(api.render).toHaveBeenCalledTimes(1));
  expect(api.opcoes?.sitekey).toBe("1x00000000000000000000AA");
  api.opcoes?.callback("tok");
  expect(onToken).toHaveBeenCalledWith("tok");
});

it("expira e falha avisam quem usa", async () => {
  const api = instalarTurnstileFalso();
  const onExpirar = vi.fn();
  const onFalha = vi.fn();
  render(<Turnstile siteKey="k" onToken={vi.fn()} onExpirar={onExpirar} onFalha={onFalha} />);
  await waitFor(() => expect(api.render).toHaveBeenCalled());
  api.opcoes?.["expired-callback"]();
  const tratado = api.opcoes?.["error-callback"]("600010");
  expect(onExpirar).toHaveBeenCalled();
  expect(onFalha).toHaveBeenCalledWith("desafio");
  expect(tratado).toBe(true);
});

it("reiniciar chama reset, e desmontar chama remove", async () => {
  const api = instalarTurnstileFalso();
  const ref = createRef<TurnstileRef>();
  const { unmount } = render(<Turnstile ref={ref} siteKey="k" onToken={vi.fn()} onExpirar={vi.fn()} onFalha={vi.fn()} />);
  await waitFor(() => expect(api.render).toHaveBeenCalled());
  ref.current?.reiniciar();
  expect(api.reset).toHaveBeenCalledWith("w1");
  unmount();
  expect(api.remove).toHaveBeenCalledWith("w1");
});

it("script que não carrega → onFalha", async () => {
  const onFalha = vi.fn();
  render(<Turnstile siteKey="k" onToken={vi.fn()} onExpirar={vi.fn()} onFalha={onFalha} />);
  const script = document.head.querySelector<HTMLScriptElement>("script[data-turnstile]");
  expect(script?.src).toBe("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit");
  script?.dispatchEvent(new Event("error"));
  await waitFor(() => expect(onFalha).toHaveBeenCalledWith("script"));
});

it("script que não responde em 15 s → onFalha, e um script que falhou é trocado na próxima vez", async () => {
  vi.useFakeTimers();
  try {
    const onFalha = vi.fn();
    const { unmount } = render(<Turnstile siteKey="k" onToken={vi.fn()} onExpirar={vi.fn()} onFalha={onFalha} />);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(onFalha).toHaveBeenCalled();
    expect(document.head.querySelector("script[data-turnstile]")).toBeNull();
    unmount();
  } finally {
    vi.useRealTimers();
  }
});
