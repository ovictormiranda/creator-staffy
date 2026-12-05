import { validarTurnstile } from "./turnstile";

it("manda segredo, token e IP ao siteverify e aceita success", async () => {
  const f = vi.fn(async (_url: string, _init?: RequestInit) =>
    Response.json({ success: true }),
  );
  await expect(validarTurnstile("tok", "1.2.3.4", "segredo", f)).resolves.toBe(
    true,
  );
  const [url, init] = f.mock.calls[0];
  expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
  const corpo = init?.body as URLSearchParams;
  expect(corpo.get("secret")).toBe("segredo");
  expect(corpo.get("response")).toBe("tok");
  expect(corpo.get("remoteip")).toBe("1.2.3.4");
});

it("recusa quando o Cloudflare diz não", async () => {
  await expect(
    validarTurnstile("tok", "1.2.3.4", "s", async () =>
      Response.json({ success: false }),
    ),
  ).resolves.toBe(false);
});

it("falha de rede ou resposta estranha recusa (fecha em vez de abrir)", async () => {
  await expect(
    validarTurnstile("tok", "1.2.3.4", "s", async () => {
      throw new Error("rede");
    }),
  ).resolves.toBe(false);
  await expect(
    validarTurnstile(
      "tok",
      "1.2.3.4",
      "s",
      async () => new Response("x", { status: 500 }),
    ),
  ).resolves.toBe(false);
});

it("IP desconhecido não vai no pedido", async () => {
  const f = vi.fn(async (_url: string, _init?: RequestInit) =>
    Response.json({ success: true }),
  );
  await validarTurnstile("tok", "desconhecido", "s", f);
  expect((f.mock.calls[0][1]?.body as URLSearchParams).has("remoteip")).toBe(
    false,
  );
});
