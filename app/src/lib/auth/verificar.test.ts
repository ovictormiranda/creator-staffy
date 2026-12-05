import { tratarVerificacao, type DepsVerificacao } from "./verificar";

const ORIGEM = "https://creatorstaffy.com.br";

function pedido(corpo: unknown, cabecalhos: Record<string, string> = {}) {
  return new Request(`${ORIGEM}/entrar/verificar`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: ORIGEM,
      "x-forwarded-for": "200.1.2.3, 10.0.0.1",
      ...cabecalhos,
    },
    body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
  });
}

function deps(sobrescrever: Partial<DepsVerificacao> = {}) {
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const d = {
    verificar: vi.fn<DepsVerificacao["verificar"]>(async () => null),
    permitir: vi.fn<DepsVerificacao["permitir"]>(async () => true),
    validarCaptcha: vi.fn<DepsVerificacao["validarCaptcha"]>(async () => true),
    ...sobrescrever,
    log: log as unknown as DepsVerificacao["log"],
  };
  return Object.assign(d, { logs: log });
}

const valido = {
  email: "vanessa@x.com",
  codigo: "12345678",
  captchaToken: "tok",
};

it("código certo → 200 ok", async () => {
  const d = deps();
  const r = await tratarVerificacao(pedido(valido), d);
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: true });
  expect(d.verificar).toHaveBeenCalledWith("vanessa@x.com", "12345678");
});

it("normaliza e-mail e código antes de conferir", async () => {
  const d = deps();
  await tratarVerificacao(
    pedido({
      email: " Vanessa@X.com",
      codigo: "1234 5678",
      captchaToken: "tok",
    }),
    d,
  );
  expect(d.verificar).toHaveBeenCalledWith("vanessa@x.com", "12345678");
});

it.each([
  ["origem de outro site", { origin: "https://evil.com" }],
  ["sem origem", { origin: "" }],
])("%s → 403 sem conferir", async (_n, cab) => {
  const d = deps();
  const r = await tratarVerificacao(pedido(valido, cab), d);
  expect(r.status).toBe(403);
  expect(await r.json()).toEqual({ erro: "origem" });
  expect(d.verificar).not.toHaveBeenCalled();
});

it("sem JSON → 415", async () => {
  const d = deps();
  const r = await tratarVerificacao(
    pedido("email=a", { "content-type": "application/x-www-form-urlencoded" }),
    d,
  );
  expect(r.status).toBe(415);
  expect(d.verificar).not.toHaveBeenCalled();
});

it.each([
  [{ email: "vanessa", codigo: "12345678", captchaToken: "tok" }],
  [{ email: "vanessa@x.com", codigo: "1234567", captchaToken: "tok" }],
  [{ email: "vanessa@x.com", codigo: "12345678" }],
  ["{não é json"],
])("dados inválidos → 400", async (corpo) => {
  const d = deps();
  const r = await tratarVerificacao(pedido(corpo), d);
  expect(r.status).toBe(400);
  expect(await r.json()).toEqual({ erro: "dados_invalidos" });
  expect(d.verificar).not.toHaveBeenCalled();
});

it("limite por IP (o primeiro do x-forwarded-for) → 429 sem conferir", async () => {
  const d = deps({
    permitir: vi.fn(async (chave: string) => !chave.startsWith("ip:")),
  });
  const r = await tratarVerificacao(pedido(valido), d);
  expect(r.status).toBe(429);
  expect(await r.json()).toEqual({ erro: "muitas_tentativas" });
  expect(d.permitir).toHaveBeenCalledWith("ip:200.1.2.3", 20, 600);
  expect(d.verificar).not.toHaveBeenCalled();
});

it("limite por e-mail (em hash) → 429 sem conferir", async () => {
  const d = deps({
    permitir: vi.fn(async (chave: string) => !chave.startsWith("email:")),
  });
  const r = await tratarVerificacao(pedido(valido), d);
  expect(r.status).toBe(429);
  const chaves = vi.mocked(d.permitir).mock.calls.map((c) => c[0]);
  const chave = chaves.find((c) => c.startsWith("email:"))!;
  expect(chave).toMatch(/^email:[0-9a-f]{64}$/);
  expect(chaves.join(" ")).not.toContain("vanessa");
  expect(
    vi
      .mocked(d.permitir)
      .mock.calls.find((c) => c[0] === chave)
      ?.slice(1),
  ).toEqual([30, 600]);
  expect(d.verificar).not.toHaveBeenCalled();
});

it("limite estrito é por e-mail e IP juntos: quem erra de outro IP não tranca a creator", async () => {
  const contagem = new Map<string, number>();
  const permitir = vi.fn(async (chave: string, limite: number) => {
    const n = contagem.get(chave) ?? 0;
    if (n >= limite) return false;
    contagem.set(chave, n + 1);
    return true;
  });
  const atacante = deps({
    permitir,
    verificar: vi.fn(async () => ({ code: "otp_expired" })),
  });
  for (let i = 0; i < 6; i++)
    await tratarVerificacao(
      pedido(valido, { "x-forwarded-for": "9.9.9.9" }),
      atacante,
    );
  const r = await tratarVerificacao(
    pedido(valido, { "x-forwarded-for": "200.1.2.3" }),
    deps({ permitir }),
  );
  expect(r.status).toBe(200);
  expect(permitir).toHaveBeenCalledWith(
    expect.stringMatching(/^emailip:[0-9a-f]{64}:200\.1\.2\.3$/),
    5,
    600,
  );
});

it("captcha inválido → 403 sem contar tentativa nem conferir", async () => {
  const d = deps({ validarCaptcha: vi.fn(async () => false) });
  const r = await tratarVerificacao(pedido(valido), d);
  expect(r.status).toBe(403);
  expect(await r.json()).toEqual({ erro: "captcha" });
  expect(d.validarCaptcha).toHaveBeenCalledWith("tok", "200.1.2.3");
  expect(d.permitir).not.toHaveBeenCalled();
  expect(d.verificar).not.toHaveBeenCalled();
});

it("código errado → 401 com o código do Supabase", async () => {
  const d = deps({ verificar: vi.fn(async () => ({ code: "otp_expired" })) });
  const r = await tratarVerificacao(pedido(valido), d);
  expect(r.status).toBe(401);
  expect(await r.json()).toEqual({ erro: "otp_expired" });
});

it("falha inesperada → 500, sem e-mail nem código no log", async () => {
  const d = deps({
    verificar: vi.fn(async () => {
      throw new Error("vanessa@x.com 12345678 boom");
    }),
  });
  const r = await tratarVerificacao(pedido(valido), d);
  expect(r.status).toBe(500);
  expect(await r.json()).toEqual({ erro: "interno" });
  const tudo = JSON.stringify([
    d.logs.info.mock.calls,
    d.logs.warn.mock.calls,
    d.logs.error.mock.calls,
  ]);
  expect(d.logs.error).toHaveBeenCalled();
  expect(tudo).not.toContain("vanessa");
  expect(tudo).not.toContain("12345678");
});

it("os três limites são conferidos ao mesmo tempo (uma ida ao banco em vez de três em fila)", async () => {
  let soltar: () => void = () => {};
  const portao = new Promise<void>((r) => (soltar = r));
  const permitir = vi.fn(async () => {
    await portao;
    return true;
  });
  const d = deps({ permitir });
  const resposta = tratarVerificacao(pedido(valido), d);
  await vi.waitFor(() => expect(permitir).toHaveBeenCalledTimes(3));
  soltar();
  expect((await resposta).status).toBe(200);
});
