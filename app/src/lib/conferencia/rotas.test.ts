// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { Sessao } from "@/lib/preparacao/tipos";
import { assinatura } from "./conferencia";
import { tratarConferir, type DepsConferir } from "./rotas";

const ORIGEM = "https://creatorstaffy.com.br";
const S = "77777777-7777-4777-8777-777777777771";
const C = "11111111-1111-4111-8111-111111111111";
const pedido = (corpo: unknown) => new Request(`${ORIGEM}/api/ia/conferir`, { method: "POST", headers: { origin: ORIGEM, "content-type": "application/json" }, body: JSON.stringify(corpo) });
const slot = (texto: string) => ({ hist: [{ texto }], i: 0 });
const sessao = { id: S, status: "preparando", produto_id: "p", ganchos: [slot("Gancho A"), slot("Gancho B")], ctas: [slot("CTA A")], modulos: [{ texto: "Módulo A", obrig: false }], mod_sel: [0] } as unknown as Sessao;
const AV = JSON.stringify({
  nota: 7, justificativa: "Bom.", variedade: null,
  criterios: ["ganchos", "entrega", "historia", "ctas"].map((chave) => ({ chave, nota: 7, frase: "ok" })),
  problemas: [{ kind: "ganchos", k: 1, problema: "Fraco", prioridade: 2 }], faltam: [], marcas: [{ kind: "ganchos", k: 0, papel: "abre", exige: null }],
});
const SUG = JSON.stringify({ sugestoes: [{ kind: "ganchos", k: 1, texto: "Gancho B melhor", porque: "Mais direto" }], novosModulos: [] });

function deps(o: { papel?: string; limite?: boolean; respostas?: (string | Error)[]; sessaoAlheia?: boolean; status?: string } = {}): DepsConferir {
  const respostas = [...(o.respostas ?? [AV, SUG])];
  return {
    usuario: async () => ({ id: "u" }),
    creatorAtual: async () => ({ id: C, papel: (o.papel ?? "dona") as "dona" }),
    temIa: () => true,
    registrar: vi.fn(async () => !o.limite),
    sessao: vi.fn(async () => ({ creatorId: o.sessaoAlheia ? "outra" : C, sessao: { ...sessao, status: o.status ?? "preparando" }, produto: { nome: "Vestido", nicho: "Moda" } })),
    jeitoDela: vi.fn(async () => [{ antes: "EXEMPLO-ANTES", depois: "EXEMPLO-DEPOIS" }]),
    chamar: vi.fn(async () => {
      const r = respostas.shift() ?? "";
      if (r instanceof Error) throw r;
      return r;
    }),
    modelo: "sonnet",
    agora: () => 1000,
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
}

describe("POST /api/ia/conferir (26)", () => {
  it("avalia, sugere e devolve a conferência; o avaliador não recebe o jeito dela", async () => {
    const d = deps();
    const r = await tratarConferir(pedido({ sessaoId: S }), d);
    expect(r.status).toBe(200);
    const { conferencia } = await r.json();
    expect(conferencia).toMatchObject({ nota: 7, parcial: false, sugestoes: [{ kind: "ganchos", k: 1, texto: "Gancho B melhor", ganho: true }] });
    const [avaliador, sugestor] = vi.mocked(d.chamar).mock.calls.map((c) => c[1]);
    expect(avaliador).not.toContain("EXEMPLO-ANTES");
    expect(sugestor).toContain("EXEMPLO-ANTES");
    expect(d.registrar).toHaveBeenCalledWith(C, "conferir");
  });
  it("sugestor falhou: nota e problemas, parcial", async () => {
    const r = await tratarConferir(pedido({ sessaoId: S }), deps({ respostas: [AV, new Error("IA 500")] }));
    expect(r.status).toBe(200);
    expect((await r.json()).conferencia).toMatchObject({ parcial: true, sugestoes: [], problemas: [{ k: 1 }] });
  });
  it("I3/I6: a tela manda a versão que vê; versão diferente ou fora da curadoria → 409 sem gastar o limite", async () => {
    const d1 = deps();
    const r1 = await tratarConferir(pedido({ sessaoId: S, assinatura: "velha" }), d1);
    expect(r1.status).toBe(409);
    expect(await r1.json()).toEqual({ erro: "desatualizada" });
    expect(d1.registrar).not.toHaveBeenCalled();
    expect((await tratarConferir(pedido({ sessaoId: S, assinatura: assinatura(sessao) }), deps())).status).toBe(200);
    const d2 = deps({ status: "pronto" });
    const r2 = await tratarConferir(pedido({ sessaoId: S }), d2);
    expect(r2.status).toBe(409);
    expect(await r2.json()).toEqual({ erro: "fora_da_curadoria" });
    expect(d2.registrar).not.toHaveBeenCalled();
  });
  it("staging: o avaliador tem espaço para responder (roteiro de 26 itens cortava em 4000 tokens) e pede respostas curtas", async () => {
    const d = deps();
    await tratarConferir(pedido({ sessaoId: S }), d);
    const [, prompt, limite, tokens] = vi.mocked(d.chamar).mock.calls[0];
    expect(tokens).toBeGreaterThanOrEqual(8_000);
    expect(limite).toBe(60_000);
    expect(prompt).toMatch(/no máximo 8 problemas/);
    expect(prompt).toMatch(/sem espaços nem quebras/);
  });
  it("resposta cortada do avaliador: 502 e o log diz o tamanho e se terminou", async () => {
    const d = deps({ respostas: ['{"nota": 7, "justificativa": "Bom", "marcas": [{"kind":"gan'] });
    expect((await tratarConferir(pedido({ sessaoId: S }), d)).status).toBe(502);
    expect(d.log.warn).toHaveBeenCalledWith(expect.objectContaining({ evento: "conferir_avaliador_falhou", tamanho: 59, terminou: false }));
  });
  it("I4: o avaliador sabe que prioridade 3 é o que mais sobe a nota", async () => {
    const d = deps();
    await tratarConferir(pedido({ sessaoId: S }), d);
    expect(vi.mocked(d.chamar).mock.calls[0][1]).toMatch(/3 = o que mais sobe a nota/);
  });
  it("avaliador inútil → 502; mentora 403; limite 429; sessão de outra creator 404", async () => {
    expect((await tratarConferir(pedido({ sessaoId: S }), deps({ respostas: ["nada"] }))).status).toBe(502);
    expect((await tratarConferir(pedido({ sessaoId: S }), deps({ papel: "mentora" }))).status).toBe(403);
    expect((await tratarConferir(pedido({ sessaoId: S }), deps({ limite: true }))).status).toBe(429);
    expect((await tratarConferir(pedido({ sessaoId: S }), deps({ sessaoAlheia: true }))).status).toBe(404);
  });
});

describe("prazo total da conferência (29)", () => {
  it("avaliador demorou: sugestor não roda e vem parcial; com tempo, recebe o que sobra (até 45 s)", async () => {
    let t = 1000;
    const lento = deps();
    lento.agora = () => t;
    vi.mocked(lento.chamar).mockImplementationOnce(async () => ((t += 100_000), AV));
    const r = await tratarConferir(pedido({ sessaoId: S }), lento);
    expect((await r.json()).conferencia.parcial).toBe(true);
    expect(lento.chamar).toHaveBeenCalledTimes(1);
    let t2 = 1000;
    const ok = deps();
    ok.agora = () => t2;
    vi.mocked(ok.chamar).mockImplementationOnce(async () => ((t2 += 60_000), AV));
    await tratarConferir(pedido({ sessaoId: S }), ok);
    expect(vi.mocked(ok.chamar).mock.calls[1][2]).toBe(45_000);
    let t3 = 1000;
    const meio = deps();
    meio.agora = () => t3;
    vi.mocked(meio.chamar).mockImplementationOnce(async () => ((t3 += 80_000), AV));
    await tratarConferir(pedido({ sessaoId: S }), meio);
    expect(vi.mocked(meio.chamar).mock.calls[1][2]).toBe(30_000);
  });
});
