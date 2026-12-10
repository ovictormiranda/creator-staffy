// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { Sessao } from "@/lib/preparacao/tipos";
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

function deps(o: { papel?: string; limite?: boolean; respostas?: (string | Error)[]; sessaoAlheia?: boolean } = {}): DepsConferir {
  const respostas = [...(o.respostas ?? [AV, SUG])];
  return {
    usuario: async () => ({ id: "u" }),
    creatorAtual: async () => ({ id: C, papel: (o.papel ?? "dona") as "dona" }),
    temIa: () => true,
    registrar: vi.fn(async () => !o.limite),
    sessao: vi.fn(async () => ({ creatorId: o.sessaoAlheia ? "outra" : C, sessao, produto: { nome: "Vestido", nicho: "Moda" } })),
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
  it("avaliador inútil → 502; mentora 403; limite 429; sessão de outra creator 404", async () => {
    expect((await tratarConferir(pedido({ sessaoId: S }), deps({ respostas: ["nada"] }))).status).toBe(502);
    expect((await tratarConferir(pedido({ sessaoId: S }), deps({ papel: "mentora" }))).status).toBe(403);
    expect((await tratarConferir(pedido({ sessaoId: S }), deps({ limite: true }))).status).toBe(429);
    expect((await tratarConferir(pedido({ sessaoId: S }), deps({ sessaoAlheia: true }))).status).toBe(404);
  });
});
