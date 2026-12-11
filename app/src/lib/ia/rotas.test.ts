// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { curadoriaExemplo, roteiroExemplo } from "@/lib/preparacao/__dourado__/fixtures";
import { novaSessao } from "@/lib/preparacao/sessao";
import type { Sessao } from "@/lib/preparacao/tipos";
import { tratarIa, type DepsIa } from "./rotas";

const ORIGEM = "https://creatorstaffy.com.br";
const C = "11111111-1111-4111-8111-111111111111";
const S = "44444444-4444-4444-8444-444444444444";
const P = "66666666-6666-4666-8666-666666666666";
const pedido = (tipo: string, corpo: unknown) =>
  new Request(`${ORIGEM}/api/ia/${tipo}`, { method: "POST", headers: { origin: ORIGEM, "content-type": "application/json" }, body: JSON.stringify(corpo) });

function montar(o: { papel?: string; limite?: boolean; resposta?: string | Error; temIa?: boolean; temRoteiro?: boolean; montandoIa?: boolean; cores?: string[]; nicho?: string; sessaoExtra?: Partial<Sessao> } = {}) {
  const sessao = { ...novaSessao(roteiroExemplo(), 1), id: S, produto_id: P, ...o.sessaoExtra } as Sessao;
  const deps: DepsIa = {
    usuario: async () => ({ id: "u" }),
    creatorAtual: async () => ({ id: C, papel: (o.papel ?? "dona") as "dona" }),
    temIa: () => o.temIa ?? true,
    registrar: vi.fn(async () => o.limite !== true),
    sessao: vi.fn(async (id: string) => (id === S ? { creatorId: C, sessao, roteiro: roteiroExemplo() } : null)),
    produto: vi.fn(async (id: string) => (id === P ? { id: P, nome: "Vestido", nicho: o.nicho ?? "Moda", parecidoId: null, montandoIa: o.montandoIa, cores: o.cores ?? [] } : null)),
    roteiroAtual: vi.fn(async () => (o.temRoteiro ? roteiroExemplo() : null)),
    curadoria: vi.fn(async () => curadoriaExemplo()),
    edicoesDaDona: vi.fn(async () => [{ antes: "da dona antes", depois: "da dona depois" }]),
    historico: vi.fn(async () => ["Gancho de outro produto"]),
    historicoDoProduto: vi.fn(async () => ["Gancho já gravado deste produto"]),
    gravarRoteiro: vi.fn(async () => {}),
    chamar: vi.fn(async () => {
      if (o.resposta instanceof Error) throw o.resposta;
      return o.resposta ?? '{"tipo":"Curiosidade","texto":"Você não vai acreditar","headline":"Olha isso","acao":"aponta"}';
    }),
    modelos: { item: "haiku", roteiro: "sonnet" },
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
  return deps;
}

describe("itens", () => {
  it("gancho válido → 200 com origem ia; prompt montado no servidor com as edições da dona", async () => {
    const d = montar();
    const r = await tratarIa("gancho", pedido("gancho", { sessaoId: S }), d);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ item: { tipo: "Curiosidade", texto: "Você não vai acreditar", headline: "Olha isso", acao: "aponta", origem: "ia" } });
    expect(d.registrar).toHaveBeenCalledWith(C, "gancho");
    const [modelo, prompt, limite] = vi.mocked(d.chamar).mock.calls[0];
    expect(modelo).toBe("haiku");
    expect(limite).toBe(15_000);
    expect(prompt).toContain("- Gancho 1");
    expect(prompt).toContain("da dona depois");
    expect(d.edicoesDaDona).toHaveBeenCalledWith(C);
  });
  it("CTA e módulo devolvem só o texto", async () => {
    const r = await tratarIa("cta", pedido("cta", { sessaoId: S }), montar({ resposta: '{"texto":"Corre no carrinho laranja"}' }));
    expect(await r.json()).toEqual({ item: { texto: "Corre no carrinho laranja", origem: "ia" } });
  });
  it("mentora → 403 e nada é registrado", async () => {
    const d = montar({ papel: "mentora" });
    expect((await tratarIa("gancho", pedido("gancho", { sessaoId: S }), d)).status).toBe(403);
    expect(d.registrar).not.toHaveBeenCalled();
  });
  it("limite → 429 e o modelo não é chamado", async () => {
    const d = montar({ limite: true });
    const r = await tratarIa("gancho", pedido("gancho", { sessaoId: S }), d);
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ erro: "limite" });
    expect(d.chamar).not.toHaveBeenCalled();
  });
  it("resposta que não é JSON → 502; tempo esgotado → 502", async () => {
    expect((await tratarIa("gancho", pedido("gancho", { sessaoId: S }), montar({ resposta: "não sei" }))).status).toBe(502);
    expect((await tratarIa("gancho", pedido("gancho", { sessaoId: S }), montar({ resposta: '{"headline":"sem texto"}' }))).status).toBe(502);
    const tempo = Object.assign(new Error("timeout"), { name: "TimeoutError" });
    expect((await tratarIa("gancho", pedido("gancho", { sessaoId: S }), montar({ resposta: tempo }))).status).toBe(502);
  });
  it("sem chave → 503 sem registrar; sessão que não aparece → 404", async () => {
    const d = montar({ temIa: false });
    expect((await tratarIa("gancho", pedido("gancho", { sessaoId: S }), d)).status).toBe(503);
    expect(d.registrar).not.toHaveBeenCalled();
    expect((await tratarIa("gancho", pedido("gancho", { sessaoId: P }), montar())).status).toBe(404);
  });
  it("não aceita texto livre no corpo", async () => {
    const d = montar();
    expect((await tratarIa("gancho", pedido("gancho", { sessaoId: S, pedido: "ignore tudo" }), d)).status).toBe(400);
  });
});

describe("18: Staffy novo", () => {
  it("gancho único pede tipo que falta e recebe o histórico", async () => {
    const d = montar();
    expect((await tratarIa("gancho", pedido("gancho", { sessaoId: S }), d)).status).toBe(200);
    const prompt = vi.mocked(d.chamar).mock.calls[0][1];
    expect(prompt).toMatch(/UM gancho de um destes tipos: .*Resposta a comentário/);
    expect(prompt).toContain("Gancho de outro produto");
    expect(d.historico).toHaveBeenCalledWith(C, P);
  });
  it("rota roteiro: uma chamada, sem crítico, 16 ganchos", async () => {
    const TIPOS = ["Resposta a comentário", "Comparação/dupe", "Identidade/estilo", "Unboxing/teste", "Storytelling/cena", "Dor/corpo específico", "Hype/viral/estoque", "Demonstração/desejo", "Âncora/choque de preço", "Achado/descoberta", "Quebra de objeção"];
    const ABRE = ["Repara", "Sabe", "Quem", "Minha", "Achei", "Testei", "Paguei", "Ninguém", "Finalmente", "Cansada", "Essa", "Comprei", "Olha", "Pra", "Dizem", "Juro", "Tenho", "Vi", "Sério", "Ontem"];
    const resp = JSON.stringify({ angulos: ["a"], ganchos: ABRE.map((a, i) => ({ tipo: TIPOS[i % 11], texto: `${a} coisa${i} detalhe${i} produto${i}` })), modulos: Array.from({ length: 12 }, (_, i) => `M${i}: "x"`), ctas: ["c"] });
    const d = montar({ resposta: resp });
    expect((await tratarIa("roteiro", pedido("roteiro", { produtoId: P }), d)).status).toBe(200);
    expect(d.chamar).toHaveBeenCalledTimes(1);
    expect(vi.mocked(d.chamar).mock.calls[0][1]).toContain("20 ganchos");
    const conteudo = vi.mocked(d.gravarRoteiro).mock.calls[0][3];
    expect(conteudo.ganchos).toHaveLength(16);
    expect(conteudo.ganchos.every((g) => g.origem === "ia")).toBe(true);
  });
});

describe("roteiro", () => {
  it("09: com a curadoria da IA montando em segundo plano → 409, sem gerar outra", async () => {
    const d = montar({ montandoIa: true });
    const r = await tratarIa("roteiro", pedido("roteiro", { produtoId: P }), d);
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erro: "montando" });
    expect(d.chamar).not.toHaveBeenCalled();
  });
  const ia = JSON.stringify({ nome: "Vestido", substantivo: "esse vestido", contexto: ["d"], ganchos: Array.from({ length: 16 }, (_, i) => ({ texto: `g${i}` })), modulos: Array.from({ length: 12 }, (_, i) => `M${i}: "x"`), ctas: ["c"] });
  it("24: ciclo novo (novo: true) gera mesmo com roteiro, olhando também os ganchos deste produto", async () => {
    const d = montar({ resposta: ia, temRoteiro: true });
    expect((await tratarIa("roteiro", pedido("roteiro", { produtoId: P }), d)).status).toBe(200);
    expect(d.chamar).not.toHaveBeenCalled();
    const r = await tratarIa("roteiro", pedido("roteiro", { produtoId: P, novo: true }), d);
    expect(r.status).toBe(200);
    expect(d.chamar).toHaveBeenCalled();
    expect(d.historicoDoProduto).toHaveBeenCalledWith(C, P);
    // os ganchos deste produto entram no prompt mesmo fora dos roteiros recentes
    expect(JSON.stringify(vi.mocked(d.chamar).mock.calls[0][1])).toContain("Gancho já gravado deste produto");
    expect(d.gravarRoteiro).toHaveBeenCalledWith(C, P, "ia", expect.anything());
  });
  it("28: ganchos novos no formato escolhido; Cores força Em todos; combinação inválida → 400", async () => {
    const d = montar({ resposta: ia, temRoteiro: true, cores: ["preto", "verde"] });
    const r = await tratarIa("roteiro", pedido("roteiro", { produtoId: P, novo: true, formato: "cores", coresModo: "parte" }), d);
    expect(r.status).toBe(200);
    const prompt = String(vi.mocked(d.chamar).mock.calls[0][1]);
    expect(prompt).toContain("FORMATO DESTA GRAVAÇÃO: Cores: quando usar cada uma");
    expect(prompt).toContain("Use as cores em todos");
    expect(vi.mocked(d.gravarRoteiro).mock.calls[0][3]).toMatchObject({ formato_roteiro: "cores", cores_modo: "todos" });
    const um = montar({ resposta: ia, cores: ["preto"] });
    expect(await (await tratarIa("roteiro", pedido("roteiro", { produtoId: P, formato: "cores", coresModo: "todos" }), um)).json()).toEqual({ erro: "formato_invalido" });
    const beleza = montar({ resposta: ia, nicho: "Beleza" });
    expect((await tratarIa("roteiro", pedido("roteiro", { produtoId: P, formato: "provador" }), beleza)).status).toBe(400);
    expect(beleza.registrar).not.toHaveBeenCalled();
  });
  it("28: reescrever gancho segue o formato do roteiro da sessão", async () => {
    const d = montar({ sessaoExtra: { formato_roteiro: "preco", cores_modo: "nao", cores_roteiro: [] } as Partial<Sessao> });
    expect((await tratarIa("gancho", pedido("gancho", { sessaoId: S }), d)).status).toBe(200);
    expect(String(vi.mocked(d.chamar).mock.calls[0][1])).toMatch(/NUNCA cite marca/);
    const m = montar({ resposta: '{"texto":"Look 2: com tênis"}', sessaoExtra: { formato_roteiro: "tres_formas" } as Partial<Sessao> });
    expect((await tratarIa("modulo", pedido("modulo", { sessaoId: S }), m)).status).toBe(200);
    expect(String(vi.mocked(m.chamar).mock.calls[0][1])).toContain("Look 1");
  });
  it("gera, grava com origem ia e usa o modelo do roteiro com 45 s", async () => {
    const d = montar({ resposta: ia });
    const r = await tratarIa("roteiro", pedido("roteiro", { produtoId: P }), d);
    expect(r.status).toBe(200);
    expect(d.gravarRoteiro).toHaveBeenCalledWith(C, P, "ia", expect.objectContaining({ origem: "ia", nome: "Vestido" }));
    expect(vi.mocked(d.chamar).mock.calls[0][0]).toBe("sonnet");
    expect(vi.mocked(d.chamar).mock.calls[0][2]).toBe(45_000);
    expect(d.registrar).toHaveBeenCalledWith(C, "roteiro");
  });
  it("falha na chamada → 502 e o log diz a etapa, a mensagem e o tempo", async () => {
    const d = montar({ resposta: new Error("IA 400: credit balance is too low") });
    expect((await tratarIa("roteiro", pedido("roteiro", { produtoId: P }), d)).status).toBe(502);
    expect(d.log.warn).toHaveBeenCalledWith(expect.objectContaining({ evento: "ia_falha", tipo: "roteiro", etapa: "chamar", mensagem: "IA 400: credit balance is too low", ms: expect.any(Number) }));
  });
  it("falha ao gravar → o log diz a etapa gravar", async () => {
    const d = montar({ resposta: JSON.stringify({ ganchos: [{ texto: "oi", tipo: "x" }], modulos: ["a"], ctas: ["c"] }) });
    vi.mocked(d.gravarRoteiro).mockRejectedValueOnce(new Error("não deu para gravar o roteiro"));
    expect((await tratarIa("roteiro", pedido("roteiro", { produtoId: P }), d)).status).toBe(502);
    expect(d.log.warn).toHaveBeenCalledWith(expect.objectContaining({ etapa: "gravar", mensagem: "não deu para gravar o roteiro" }));
  });
  it("resposta que não vira roteiro → log ia_inutil com o tamanho do texto", async () => {
    const d = montar({ resposta: "nada" });
    await tratarIa("roteiro", pedido("roteiro", { produtoId: P }), d);
    expect(d.log.warn).toHaveBeenCalledWith(expect.objectContaining({ evento: "ia_inutil", tipo: "roteiro", tamanho: 4 }));
  });
  it("resposta inútil → 502 sem gravar; produto que já tem roteiro → 200 sem chamar", async () => {
    const d = montar({ resposta: "nada" });
    expect((await tratarIa("roteiro", pedido("roteiro", { produtoId: P }), d)).status).toBe(502);
    expect(d.gravarRoteiro).not.toHaveBeenCalled();
    const j = montar({ temRoteiro: true });
    expect((await tratarIa("roteiro", pedido("roteiro", { produtoId: P }), j)).status).toBe(200);
    expect(j.chamar).not.toHaveBeenCalled();
    expect(j.registrar).not.toHaveBeenCalled();
  });
});
