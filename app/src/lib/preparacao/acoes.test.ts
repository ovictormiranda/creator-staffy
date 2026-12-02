import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { curadoriaExemplo, mundoProtipo, roteiroExemplo } from "./__dourado__/fixtures";
import { aplicar, tempoPreparo, type Acao } from "./acoes";
import type { Sessao } from "./tipos";

const prototipo = createRequire(import.meta.url)("./__dourado__/prototipo.cjs");
const ctx = { roteiro: roteiroExemplo(), curadoria: curadoriaExemplo() };
const limpa = (s: Sessao) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== "edicoes"));

function inicio() {
  const p = prototipo(mundoProtipo());
  const s = { ...p.novaSessao("p1"), id: "s1" } as Sessao;
  return { p, s };
}
/** Aplica a mesma sequência no protótipo e no app; devolve os dois. */
function emParalelo(passos: [Acao, (p: ReturnType<typeof prototipo>, s: Sessao) => void][]) {
  const { p, s } = inicio();
  let meu = structuredClone(limpa(s)) as Sessao;
  const avisos: (string | undefined)[] = [];
  for (const [a, f] of passos) {
    f(p, s);
    const r = aplicar(meu, a, ctx);
    meu = r.sessao;
    avisos.push(r.aviso);
  }
  return { p, s, meu, avisos };
}

describe("ações iguais ao protótipo", () => {
  it("trocar avança no histórico e depois puxa do banco sem repetir", () => {
    const passos: [Acao, (p: ReturnType<typeof prototipo>, s: Sessao) => void][] = [
      [{ t: "trocar", kind: "ganchos", k: 0 }, (p, s) => p.trocar(s, "ganchos", 0)],
      [{ t: "trocar", kind: "ganchos", k: 0 }, (p, s) => p.trocar(s, "ganchos", 0)],
      [{ t: "anterior", kind: "ganchos", k: 0 }, (p, s) => p.anterior(s, "ganchos", 0)],
      [{ t: "trocar", kind: "ganchos", k: 0 }, (p, s) => p.trocar(s, "ganchos", 0)],
      [{ t: "trocar", kind: "ctas", k: 1 }, (p, s) => p.trocar(s, "ctas", 1)],
      [{ t: "trocar", kind: "modulos", k: 2 }, (p, s) => p.mTrocar(s, 2)],
    ];
    const { s, meu } = emParalelo(passos);
    expect(meu).toEqual(limpa(s));
  });
  it("trocar sem opção avisa e não muda", () => {
    const { s } = inicio();
    let meu = structuredClone(limpa(s)) as Sessao;
    let r = aplicar(meu, { t: "trocar", kind: "ctas", k: 0 }, ctx);
    for (let i = 0; i < 10 && !r.aviso; i++) {
      meu = r.sessao;
      r = aplicar(meu, { t: "trocar", kind: "ctas", k: 0 }, ctx);
    }
    expect(r.aviso).toBe("Acabaram as opções do banco. Use ✨ IA.");
    expect(r.sessao).toEqual(meu);
    expect(r.eventos).toEqual([]);
  });
  it("ajustaG: 30 → 20 vídeos tira do fim; 30 → 60 completa do banco", () => {
    const { s: menos, meu: m1 } = emParalelo([[{ t: "plano", nvid: 20 }, (p, s) => ((s.nvid = 20), p.ajustaG(s))]]);
    expect(m1).toEqual(limpa(menos));
    expect(m1.ganchos).toHaveLength(10);
    const { s: mais, meu: m2 } = emParalelo([[{ t: "plano", nvid: 60 }, (p, s) => ((s.nvid = 60), p.ajustaG(s))]]);
    expect(m2).toEqual(limpa(mais));
    expect(m2.ganchos).toHaveLength(30);
  });
  it("sem ganchos no banco, completa em branco e avisa", () => {
    const { s } = inicio();
    const curto = { ...ctx, roteiro: { ...ctx.roteiro, ganchos_alt: [] } };
    const r = aplicar(limpa(s) as Sessao, { t: "plano", nvid: 60 }, curto);
    expect(r.sessao.ganchos).toHaveLength(30);
    expect(r.sessao.ganchos.at(-1)?.hist[0].texto).toBe("[escreva o gancho]");
    expect(r.aviso).toBe("Acabaram os ganchos prontos: escreva ou use ✨ IA nos que ficaram em branco.");
  });
  it("mudar o tamanho limita a quantidade (igual ao protótipo)", () => {
    const { s, meu } = emParalelo([
      [{ t: "plano", nvid: 60 }, (p, s) => ((s.nvid = 60), p.ajustaG(s))],
      [{ t: "plano", corpo: "34" }, (p, s) => ((s.corpo = "34"), (s.nvid = Math.min(p.nvidDe(s), 34)), p.ajustaG(s))],
    ]);
    expect(meu).toEqual(limpa(s));
    expect(meu.nvid).toBe(34);
  });
  it("toggleMod: obrigatório não sai; o 16º não entra", () => {
    const { s, meu } = emParalelo([
      [{ t: "modulo", i: 13 }, (p, s) => p.toggleMod(s, 13)],
      [{ t: "modulo", i: 0 }, (p, s) => p.toggleMod(s, 0)],
      [{ t: "modulo", i: 0 }, (p, s) => p.toggleMod(s, 0)],
    ]);
    expect(meu).toEqual(limpa(s));
    let x = meu;
    for (const i of [8, 9, 10, 11, 12]) x = aplicar(x, { t: "modulo", i }, ctx).sessao;
    x = aplicar(x, { t: "novoModulo", texto: "mais um" }, ctx).sessao;
    x = aplicar(x, { t: "novoModulo", texto: "e outro" }, ctx).sessao;
    expect(x.mod_sel).toHaveLength(15);
    const r = aplicar(x, { t: "modulo", i: 7 }, ctx);
    expect(r.aviso).toBe("Máximo de 15 módulos. Tire um antes.");
    expect(r.sessao.mod_sel).toHaveLength(15);
  });
});

describe("eventos e regras do app", () => {
  it("editar gera evento com antes e depois", () => {
    const { s } = inicio();
    const r = aplicar(limpa(s) as Sessao, { t: "editar", kind: "ganchos", k: 2, valores: { texto: "Novo texto", headline: "H", acao: "a" } }, ctx);
    expect(r.sessao.ganchos[2].hist).toHaveLength(2);
    expect(r.sessao.ganchos[2].hist[1]).toMatchObject({ texto: "Novo texto", origem: "editado", base: "Gancho 3" });
    expect(r.eventos).toEqual([{ tipo: "editar", alvo_tipo: "sessao.ganchos", alvo_id: "s1#2", antes: "Gancho 3", depois: "Novo texto" }]);
  });
  it("editar sem mudança não gera nada", () => {
    const { s } = inicio();
    const r = aplicar(limpa(s) as Sessao, { t: "editar", kind: "ctas", k: 0, valores: { texto: "CTA 1" } }, ctx);
    expect(r.eventos).toEqual([]);
    expect(r.sessao.ctas[0].hist).toHaveLength(1);
  });
  it("ia no gancho e módulo novo com ia", () => {
    const { s } = inicio();
    let r = aplicar(limpa(s) as Sessao, { t: "ia", kind: "ganchos", k: 0, item: { tipo: "Curiosidade", texto: "Da IA", headline: "h", acao: "a" } }, ctx);
    expect(r.sessao.ganchos[0].hist[1]).toMatchObject({ texto: "Da IA", origem: "ia" });
    expect(r.eventos[0]).toMatchObject({ tipo: "ia", alvo_id: "s1#0", depois: "Da IA" });
    r = aplicar(r.sessao, { t: "ia", kind: "modulos", k: null, item: { texto: "Módulo da IA" } }, ctx);
    expect(r.sessao.modulos.at(-1)).toMatchObject({ texto: "Módulo da IA", origem: "ia" });
    expect(r.sessao.mod_sel).toContain(r.sessao.modulos.length - 1);
  });
  it("módulo importado sem histórico ganha histórico ao trocar", () => {
    const { s } = inicio();
    const x = limpa(s) as Sessao;
    expect(x.modulos[1].hist).toBeUndefined();
    const r = aplicar(x, { t: "trocar", kind: "modulos", k: 1 }, ctx);
    expect(r.sessao.modulos[1].hist?.[0].texto).toBe("Módulo 2");
    expect(r.sessao.modulos[1].i).toBe(1);
  });
  it("gancho extra de formato liga e desliga", () => {
    const { s } = inicio();
    let r = aplicar(limpa(s) as Sessao, { t: "ganchoExtra", formato: "tryon" }, ctx);
    expect(r.sessao.gextra).toEqual([{ texto: "Vestindo agora", headline: "Provador", acao: "veste", tipo: "Provador / vestindo", formato: "tryon", origem: "formato", ref: "", link: "" }]);
    expect(r.eventos[0]).toMatchObject({ tipo: "formato_gancho", depois: { formato: "tryon", on: true } });
    r = aplicar(r.sessao, { t: "ganchoExtra", formato: "tryon" }, ctx);
    expect(r.sessao.gextra).toEqual([]);
  });
  it("finalizar sem cenário não muda nada", () => {
    const { s } = inicio();
    const x = limpa(s) as Sessao;
    const r = aplicar(x, { t: "finalizar", agora: 2_000_000 }, ctx);
    expect(r.sessao).toEqual(x);
    expect(r.aviso).toBe("Escolha quantos cenários você vai gravar.");
  });
  it("finalizar, voltar e ajustar, cronômetro com pausa", () => {
    const { s } = inicio();
    let x = aplicar(limpa(s) as Sessao, { t: "plano", cen: 2 }, ctx).sessao;
    expect(x.modo).toBe("aleatorio");
    x = aplicar(x, { t: "pausar", agora: 1_010_000 }, ctx).sessao;
    x = aplicar(x, { t: "retomar", agora: 1_070_000 }, ctx).sessao;
    expect(tempoPreparo(x, 1_100_000)).toBe(40_000);
    const f = aplicar(x, { t: "finalizar", agora: 1_100_000 }, ctx);
    expect(f.sessao.status).toBe("pronto");
    expect(f.sessao.prep_fim).toBe(1_100_000);
    expect(tempoPreparo(f.sessao, 9_999_999)).toBe(40_000);
    const v = aplicar(f.sessao, { t: "ajustar", agora: 1_200_000 }, ctx).sessao;
    expect(v.status).toBe("preparando");
    expect(v.prep_fim).toBeNull();
    expect(tempoPreparo(v, 1_210_000)).toBe(50_000);
  });
  it("plano gera evento e com 1 cenário a montagem é sempre o mesmo cenário", () => {
    const { s } = inicio();
    const r = aplicar(limpa(s) as Sessao, { t: "plano", cen: 1, modo: "troca" }, ctx);
    expect(r.sessao.cen).toBe(1);
    expect(r.sessao.modo).toBe("mesmo");
    expect(r.eventos).toContainEqual({ tipo: "plano", alvo_tipo: "sessao.cen", alvo_id: "s1", antes: null, depois: 1 });
  });
  it("nunca muda a sessão recebida", () => {
    const { s } = inicio();
    const x = limpa(s) as Sessao;
    const antes = structuredClone(x);
    aplicar(x, { t: "trocar", kind: "ganchos", k: 0 }, ctx);
    aplicar(x, { t: "plano", nvid: 60 }, ctx);
    expect(x).toEqual(antes);
  });
  it("ação sobre um item que não existe mais (outro aparelho encolheu o plano) não muda nada nem quebra", () => {
    const { s } = inicio();
    const x = limpa(s) as Sessao;
    for (const a of [
      { t: "anterior", kind: "ganchos", k: 40 },
      { t: "trocar", kind: "ganchos", k: 40 },
      { t: "trocar", kind: "modulos", k: 40 },
      { t: "editar", kind: "ctas", k: 40, valores: { texto: "x" } },
      { t: "editar", kind: "modulos", k: 40, valores: { texto: "x" } },
      { t: "ia", kind: "ganchos", k: 40, item: { texto: "x" } },
      { t: "ia", kind: "modulos", k: 40, item: { texto: "x" } },
    ] as Acao[]) {
      const r = aplicar(x, a, ctx);
      expect(r.sessao).toBe(x);
      expect(r.eventos).toEqual([]);
    }
  });
});
