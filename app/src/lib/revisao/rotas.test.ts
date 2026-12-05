// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/videos/[acao]/route";
import { tratarVideos, type DepsVideos } from "./rotas";

const ORIGEM = "https://creatorstaffy.com.br";
const V = "11111111-1111-4111-8111-111111111111";
const S = "22222222-2222-4222-8222-222222222222";
const pedido = (acao: string, corpo: unknown) =>
  new Request(`${ORIGEM}/api/videos/${acao}`, {
    method: "POST",
    headers: { origin: ORIGEM, "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });

function montar(papel = "dona") {
  const deps: DepsVideos = {
    usuario: async () => ({ id: "u" }),
    creatorAtual: async () => ({ id: "c", papel }),
    revisar: vi.fn(async () => {}),
    textos: vi.fn(async () => {}),
    postar: vi.fn(async () => 1),
    iniciar: vi.fn(async () => {}),
    concluir: vi.fn(async () => {}),
    pausa: vi.fn(async () => {}),
    contextoIa: vi.fn(async () => ({
      creatorId: "c",
      nicho: "moda",
      produto: "Saia midi",
      fala: "olha o balanço",
      atual: "Saia linda",
      vistos: ["Saia linda"],
      edicoes: [{ antes: "a", depois: "b" }],
    })),
    registrarIa: vi.fn(async () => true),
    chamar: vi.fn(async () => '{"texto":"Gira e balança 💃"}'),
    temIa: () => true,
    modelo: "m",
    log: { info: vi.fn(), error: vi.fn() },
  };
  return deps;
}
const st = async (acao: string, corpo: unknown, d = montar()) =>
  (await tratarVideos(acao as never, pedido(acao, corpo), d)).status;

describe("rotas dos vídeos", () => {
  it("revisar, textos, iniciar e concluir chamam o banco", async () => {
    const d = montar();
    expect(
      await st("revisar", { videoId: V, status: "aprovado", tempoMs: 3000 }, d),
    ).toBe(200);
    expect(d.revisar).toHaveBeenCalledWith(V, "aprovado", null, 3000);
    expect(
      await st(
        "textos",
        {
          videoId: V,
          campo: "headline",
          slot: { hist: ["a", "b"], i: 1 },
          evento: { acao: "editar", antes: "a", depois: "b" },
        },
        d,
      ),
    ).toBe(200);
    expect(d.textos).toHaveBeenCalledWith(
      V,
      "headline",
      { hist: ["a", "b"], i: 1 },
      { acao: "editar", antes: "a", depois: "b" },
    );
    expect(await st("iniciar", { sessaoId: S }, d)).toBe(200);
    expect(await st("concluir", { sessaoId: S }, d)).toBe(200);
    expect(await st("pausa", { sessaoId: S, pausar: true }, d)).toBe(200);
    expect(d.pausa).toHaveBeenCalledWith(S, true);
  });

  it("postar converte o dia para meio-dia de Brasília; null desmarca", async () => {
    const d = montar();
    expect(await st("postar", { videoIds: [V], dia: "2026-12-01" }, d)).toBe(
      200,
    );
    expect(d.postar).toHaveBeenCalledWith([V], "2026-12-01T12:00:00-03:00");
    await st("postar", { videoIds: [V], dia: null }, d);
    expect(d.postar).toHaveBeenLastCalledWith([V], null);
  });

  it("recusa formato errado e mentora", async () => {
    expect(
      await st("revisar", {
        videoId: V,
        status: "reprovado",
        motivo: "x".repeat(501),
        tempoMs: 0,
      }),
    ).toBe(400);
    expect(await st("postar", { videoIds: [V], dia: "03/12/2026" })).toBe(400);
    expect(await st("postar", { videoIds: [V], dia: "2026-02-31" })).toBe(400);
    expect(await st("postar", { videoIds: [V], dia: "2099-01-01" })).toBe(400);
    expect(
      await st("textos", {
        videoId: V,
        campo: "titulo",
        slot: { hist: [], i: 0 },
      }),
    ).toBe(400);
    expect(
      await st(
        "revisar",
        { videoId: V, status: "aprovado", tempoMs: 0 },
        montar("mentora"),
      ),
    ).toBe(403);
  });

  it("regra do banco recusada vira 409", async () => {
    const d = montar();
    d.revisar = vi.fn(async () => {
      throw Object.assign(new Error("x"), { code: "23514" });
    });
    expect(
      await st("revisar", { videoId: V, status: "reprovado", tempoMs: 0 }, d),
    ).toBe(409);
  });

  it("✨ IA monta o pedido com a regra do campo e devolve o texto", async () => {
    const d = montar();
    const r = await tratarVideos(
      "ia",
      pedido("ia", { videoId: V, campo: "headline" }),
      d,
    );
    expect(await r.json()).toEqual({ texto: "Gira e balança 💃" });
    const prompt = (d.chamar as ReturnType<typeof vi.fn>).mock
      .calls[0][1] as string;
    expect(prompt).toContain("até 8 palavras");
    expect(prompt).toContain("Saia midi");
    expect(prompt).toContain("não repita");
    expect(d.registrarIa).toHaveBeenCalledWith("c");
    d.registrarIa = vi.fn(async () => false);
    expect(await st("ia", { videoId: V, campo: "headline" }, d)).toBe(429);
  });

  it("ação desconhecida é 404", async () => {
    expect(
      (
        await POST(pedido("apagar", {}), {
          params: Promise.resolve({ acao: "apagar" }),
        })
      ).status,
    ).toBe(404);
  });
});
