// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { tratarAvisos, type DepsAvisos } from "./rotas";

const O = "https://creatorstaffy.com.br";
const SEGREDO = "s".repeat(64);
const post = (acao: string, corpo: unknown, cab: Record<string, string> = {}) =>
  new Request(`${O}/api/avisos/${acao}`, {
    method: "POST",
    headers: { origin: O, "content-type": "application/json", ...cab },
    body: JSON.stringify(corpo),
  });
const deps = (): DepsAvisos => ({
  usuario: async () => ({ id: "u" }),
  inscrever: vi.fn(async () => {}),
  cancelar: vi.fn(async () => {}),
  disparar: vi.fn(async () => ({ avisos: 1, enviados: 1 })),
  segredo: () => SEGREDO,
});
const inscricao = {
  endpoint: "https://web.push.apple.com/abc",
  keys: { p256dh: "BNc", auth: "xyz" },
  aparelho: "iPhone",
};

describe("tratarAvisos", () => {
  it("inscrever grava a inscrição de quem está logado", async () => {
    const d = deps();
    expect(
      (await tratarAvisos("inscrever", post("inscrever", inscricao), d)).status,
    ).toBe(200);
    expect(d.inscrever).toHaveBeenCalledWith({
      endpoint: inscricao.endpoint,
      p256dh: "BNc",
      auth: "xyz",
      aparelho: "iPhone",
    });
  });
  it("endpoint que não é https → 400; sem login → 401", async () => {
    expect(
      (
        await tratarAvisos(
          "inscrever",
          post("inscrever", { ...inscricao, endpoint: "http://x" }),
          deps(),
        )
      ).status,
    ).toBe(400);
    const d = deps();
    d.usuario = async () => null;
    expect(
      (await tratarAvisos("inscrever", post("inscrever", inscricao), d)).status,
    ).toBe(401);
  });
  it("disparar exige o segredo, sem precisar de login ou origem", async () => {
    const d = deps();
    const semSegredo = new Request(`${O}/api/avisos/disparar`, {
      method: "POST",
    });
    expect((await tratarAvisos("disparar", semSegredo, d)).status).toBe(401);
    expect(d.disparar).not.toHaveBeenCalled();
    const ok = new Request(`${O}/api/avisos/disparar`, {
      method: "POST",
      headers: { authorization: `Bearer ${SEGREDO}` },
    });
    const r = await tratarAvisos("disparar", ok, d);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ avisos: 1, enviados: 1 });
  });
});
