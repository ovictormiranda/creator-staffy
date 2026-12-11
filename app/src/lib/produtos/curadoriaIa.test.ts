// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { curadoriaExemplo } from "@/lib/preparacao/__dourado__/fixtures";
import { destinatariosDe, LIMITE_CURADORIA_MS, LIMITE_FOTO_MS, tratarCuradoria, type DepsCuradoriaIa } from "./curadoriaIa";

const ORIGEM = "https://creatorstaffy.com.br";
const C = "11111111-1111-4111-8111-111111111111";
const P = "66666666-6666-4666-8666-666666666666";
const agora = new Date("2026-12-05T12:00:00Z");
const pedido = (corpo: unknown) =>
  new Request(`${ORIGEM}/api/produtos/curadoria`, {
    method: "POST",
    headers: { origin: ORIGEM, "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
const respostaIa = JSON.stringify({
  nome: "Regata",
  contexto: ["Mostre o caimento."],
  ganchos: [{ texto: "Olha essa regata" }],
  modulos: Array.from({ length: 10 }, (_, i) => `M${i}: "x"`),
  ctas: ["Carrinho laranja"],
});

function montar(
  o: {
    papel?: string;
    temRoteiro?: boolean;
    curadoriaIa?: unknown;
    ia?: () => Promise<string>;
    limite?: boolean;
    livre?: boolean;
    fotos?: boolean;
    fotosRuim?: boolean;
    extra?: Record<string, unknown>;
  } = {},
) {
  const tarefas: (() => Promise<void>)[] = [];
  let roteiro = !!o.temRoteiro;
  const c = curadoriaExemplo();
  c.templates = Array.from({ length: 16 }, (_, i) => ({
    tipo: "T",
    texto: `{O} ${i}`,
    nichos: "M",
  }));
  const dados: Record<string, unknown> = {
    descricao: "regata de poliamida, veste do P ao GG",
    curadoria_ia: o.curadoriaIa,
    ...o.extra,
  };
  if (o.fotos) dados.fotos = [{ id: "f1", chave: "c/x/produtos/p/f1.jpg" }];
  if (o.fotosRuim) dados.fotos = [{ id: "f1", chave: "c/x/p/f1.jpg" }, { id: "f2", chave: "c/x/p/ruim.jpg" }, { id: "f3", chave: "c/x/p/f3.jpg" }];
  const deps: DepsCuradoriaIa = {
    usuario: async () => ({ id: "u1" }),
    creatorAtual: vi.fn(async () => ({ id: C, papel: (o.papel ?? "dona") as "dona" | "mentora" | "operador" })),
    produto: vi.fn(async (creatorId: string, id: string) =>
      id === P && creatorId === C ? { id: P, nome: "Regata", nicho: "Moda", dados } : null,
    ),
    temRoteiro: vi.fn(async () => roteiro),
    temIa: () => true,
    registrar: vi.fn(async () => !o.limite),
    marcar: vi.fn(async () => o.livre !== false),
    curadoria: vi.fn(async () => c),
    historico: vi.fn(async () => ["Frase que ela já recebeu"]),
    edicoesDaDona: vi.fn(async () => [{ antes: "x antes", depois: "jeito dela depois" }]),
    lerFoto: vi.fn(async (chave: string) => {
      if (chave.includes("ruim")) throw new Error("foto");
      return { tipo: "image/jpeg" as const, base64: "AAA" };
    }),
    chamar: vi.fn(o.ia ?? (async () => respostaIa)),
    gravarRoteiro: vi.fn(async () => {
      roteiro = true;
    }),
    membros: vi.fn(async () => [{ user_id: "dona1", papel: "dona" }, { user_id: "u1", papel: "dona" }]),
    inscricoes: vi.fn(async (u: string) => [
      { endpoint: `e-${u}`, p256dh: "k", auth: "a" },
    ]),
    enviar: vi.fn(async () => 201),
    desativar: vi.fn(async () => {}),
    depois: (f) => void tarefas.push(f),
    agora: () => agora,
    modelo: "claude-x",
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
  return {
    deps,
    rodar: async () => {
      for (const t of tarefas.splice(0)) await t();
    },
    tarefas,
  };
}

describe("curadoria da IA em segundo plano", () => {
  it("responde 202 antes de gerar; depois grava o roteiro da IA e avisa", async () => {
    const { deps, rodar, tarefas } = montar({ fotos: true });
    const r = await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), deps);
    expect(r.status).toBe(202);
    expect(deps.marcar).toHaveBeenCalledWith(
      P,
      { estado: "montando", desde: agora.toISOString() },
      true,
    );
    expect(deps.chamar).not.toHaveBeenCalled();
    expect(tarefas).toHaveLength(1);
    await rodar();
    const [, prompt, , , imagens] = vi.mocked(deps.chamar).mock.calls[0];
    expect(prompt).toContain("regata de poliamida, veste do P ao GG");
    expect(imagens).toEqual([{ tipo: "image/jpeg", base64: "AAA" }]);
    expect(deps.gravarRoteiro).toHaveBeenCalledWith(
      C,
      P,
      "ia",
      expect.objectContaining({ origem: "ia" }),
    );
    expect(deps.marcar).toHaveBeenLastCalledWith(
      P,
      { estado: "pronta", desde: agora.toISOString() },
      false,
    );
    expect(deps.enviar).toHaveBeenCalledTimes(2);
    expect(vi.mocked(deps.enviar).mock.calls[0][1]).toEqual({
      titulo: "Seu Staffy finalizou a curadoria da Regata",
      corpo: "Toque para ver as ideias e começar a gravar.",
      url: `/app/produtos/${P}`,
    });
  });
  it("18: chama redator e crítico e grava 16 ganchos", async () => {
    const TIPOS = ["Resposta a comentário", "Comparação/dupe", "Identidade/estilo", "Unboxing/teste", "Storytelling/cena", "Dor/corpo específico", "Hype/viral/estoque", "Demonstração/desejo", "Âncora/choque de preço", "Achado/descoberta", "Quebra de objeção"];
    const ABRE = ["Repara", "Sabe", "Quem", "Minha", "Achei", "Testei", "Paguei", "Ninguém", "Finalmente", "Cansada", "Essa", "Comprei", "Olha", "Pra", "Dizem", "Juro", "Tenho", "Vi", "Sério", "Ontem", "Hoje", "Agora", "Depois", "Quando", "Nunca", "Sempre", "Talvez", "Enfim"];
    const redator = JSON.stringify({ angulos: ["a"], ganchos: ABRE.map((a, i) => ({ tipo: TIPOS[i % 11], texto: `${a} coisa${i} detalhe${i} produto${i}` })), modulos: Array.from({ length: 12 }, (_, i) => `M${i}: "x"`), ctas: ["c"] });
    const critico = JSON.stringify({ ganchos: ABRE.map((_, i) => ({ i, nota: 28 - i })) });
    const { deps, rodar } = montar({ ia: async () => (vi.mocked(deps.chamar).mock.calls.length === 1 ? redator : critico) });
    await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), deps);
    await rodar();
    expect(deps.chamar).toHaveBeenCalledTimes(2);
    expect(vi.mocked(deps.chamar).mock.calls[1][1]).toContain("editora-chefe");
    const conteudo = vi.mocked(deps.gravarRoteiro).mock.calls[0][3];
    expect(conteudo.ganchos).toHaveLength(16);
    expect(conteudo.ganchos[0].texto).toBe("Repara coisa0 detalhe0 produto0");
  });
  it("18: crítico falhou ainda grava e avisa pronta", async () => {
    const { deps, rodar } = montar();
    await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), deps);
    await rodar();
    expect(deps.gravarRoteiro).toHaveBeenCalled();
    expect(deps.marcar).toHaveBeenLastCalledWith(P, { estado: "pronta", desde: agora.toISOString() }, false);
  });
  it("18: histórico e edições chegam ao prompt do redator", async () => {
    const { deps, rodar } = montar();
    await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), deps);
    await rodar();
    const prompt = vi.mocked(deps.chamar).mock.calls[0][1];
    expect(prompt).toContain("Frase que ela já recebeu");
    expect(prompt).toContain("jeito dela depois");
    expect(deps.historico).toHaveBeenCalledWith(C, P);
  });
  it("28: a primeira curadoria usa o formato e as cores do produto novo", async () => {
    const { deps, rodar } = montar({ extra: { cores: ["preto", "verde"], formato_inicial: { formato: "tres_ocasioes", coresModo: "parte" } } });
    await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), deps);
    await rodar();
    const prompt = vi.mocked(deps.chamar).mock.calls[0][1];
    expect(prompt).toContain("FORMATO DESTA GRAVAÇÃO: 1 peça 3 ocasiões");
    expect(prompt).toContain("CORES DA PEÇA: preto, verde");
    expect(vi.mocked(deps.gravarRoteiro).mock.calls[0][3]).toMatchObject({ formato_roteiro: "tres_ocasioes", cores_modo: "parte" });
  });
  it("28: formato inicial que deixou de servir (cores apagadas) vira Livre", async () => {
    const { deps, rodar } = montar({ extra: { cores: ["preto"], formato_inicial: { formato: "cores", coresModo: "todos" } } });
    await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), deps);
    await rodar();
    expect(vi.mocked(deps.chamar).mock.calls[0][1]).not.toContain("FORMATO DESTA GRAVAÇÃO");
    expect(vi.mocked(deps.gravarRoteiro).mock.calls[0][3]).toMatchObject({ formato_roteiro: "livre" });
  });
  it("11: uma foto ilegível não tira as outras", async () => {
    const { deps, rodar } = montar({ fotosRuim: true });
    await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), deps);
    await rodar();
    const [, prompt, , , imagens] = vi.mocked(deps.chamar).mock.calls[0];
    expect(imagens).toHaveLength(2);
    expect(prompt).toContain("2 fotos do produto");
    expect(deps.gravarRoteiro).toHaveBeenCalled();
  });
  it("erro da IA → falhou, push de falha e nenhum roteiro", async () => {
    const { deps, rodar } = montar({
      ia: async () => {
        throw new Error("IA 500");
      },
    });
    await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), deps);
    await rodar();
    expect(deps.gravarRoteiro).not.toHaveBeenCalled();
    expect(deps.marcar).toHaveBeenLastCalledWith(
      P,
      { estado: "falhou", desde: agora.toISOString() },
      false,
    );
    expect(vi.mocked(deps.enviar).mock.calls[0][1]).toEqual({
      titulo: "Seu Staffy precisa da sua ajuda com a Regata",
      corpo: "Ele não conseguiu criar a curadoria sozinho. Toque para ele tentar de novo ou para ajudar agora.",
      url: `/app/produtos/${P}`,
    });
  });
  it("resposta inútil da IA também é falha", async () => {
    const { deps, rodar } = montar({ ia: async () => "desculpe" });
    await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), deps);
    await rodar();
    expect(deps.gravarRoteiro).not.toHaveBeenCalled();
    expect(deps.marcar).toHaveBeenLastCalledWith(
      P,
      expect.objectContaining({ estado: "falhou" }),
      false,
    );
  });
  it("já montando há 1 min → não agenda de novo; há 6 min → agenda", async () => {
    const um = montar({
      curadoriaIa: { estado: "montando", desde: "2026-12-05T11:59:00Z" },
    });
    const r = await tratarCuradoria(
      pedido({ produtoId: P, de: "ia" }),
      um.deps,
    );
    expect(r.status).toBe(202);
    expect(await r.json()).toEqual({ estado: "montando" });
    expect(um.tarefas).toHaveLength(0);
    expect(um.deps.registrar).not.toHaveBeenCalled();
    const seis = montar({
      curadoriaIa: { estado: "montando", desde: "2026-12-05T11:54:00Z" },
    });
    await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), seis.deps);
    expect(seis.tarefas).toHaveLength(1);
  });
  it("outro pedido marcou antes (corrida) → não agenda", async () => {
    const { deps, tarefas } = montar({ livre: false });
    const r = await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), deps);
    expect(await r.json()).toEqual({ estado: "montando" });
    expect(tarefas).toHaveLength(0);
  });
  it("produto com roteiro → ja_tem; a geração nunca sobrescreve", async () => {
    const { deps, tarefas } = montar({ temRoteiro: true });
    const r = await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), deps);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ estado: "ja_tem" });
    expect(tarefas).toHaveLength(0);
    const corrida = montar();
    await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), corrida.deps);
    vi.mocked(corrida.deps.temRoteiro).mockResolvedValue(true);
    await corrida.rodar();
    expect(corrida.deps.gravarRoteiro).not.toHaveBeenCalled();
  });
  it("limite de pedidos → 429", async () => {
    expect(
      (
        await tratarCuradoria(
          pedido({ produtoId: P, de: "ia" }),
          montar({ limite: true }).deps,
        )
      ).status,
    ).toBe(429);
  });
  it("de: eu grava o roteiro do banco do nicho", async () => {
    const { deps } = montar();
    const r = await tratarCuradoria(pedido({ produtoId: P, de: "eu" }), deps);
    expect(r.status).toBe(200);
    expect(deps.gravarRoteiro).toHaveBeenCalledWith(
      C,
      P,
      "banco",
      expect.objectContaining({ origem: "banco" }),
    );
  });
  it("revisão: produto de outra creator dela (onde é mentora) → 404, nada gravado", async () => {
    const { deps, tarefas } = montar();
    vi.mocked(deps.creatorAtual).mockResolvedValue({ id: "22222222-2222-4222-8222-222222222222", papel: "dona" });
    const r = await tratarCuradoria(pedido({ produtoId: P, de: "ia" }), deps);
    expect(r.status).toBe(404);
    expect(deps.marcar).not.toHaveBeenCalled();
    expect(tarefas).toHaveLength(0);
  });
  it("revisão: o tempo da geração cabe nos 120 s da rota com folga", () => {
    expect(LIMITE_CURADORIA_MS + LIMITE_FOTO_MS + 20_000).toBeLessThanOrEqual(120_000);
  });
  it("revisão: aviso vai para donas e operadores da creator e para quem pediu, sem repetir", () => {
    expect(destinatariosDe([{ user_id: "d", papel: "dona" }, { user_id: "o", papel: "operador" }, { user_id: "m", papel: "mentora" }], "d")).toEqual(["d", "o"]);
    expect(destinatariosDe([{ user_id: "d", papel: "dona" }], "o2")).toEqual(["d", "o2"]);
  });
  it("mentora → 403; produto de fora → 404", async () => {
    expect(
      (
        await tratarCuradoria(
          pedido({ produtoId: P, de: "ia" }),
          montar({ papel: "mentora" }).deps,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await tratarCuradoria(
          pedido({
            produtoId: "77777777-7777-4777-8777-777777777777",
            de: "ia",
          }),
          montar().deps,
        )
      ).status,
    ).toBe(404);
  });
});
