import { describe, expect, it, vi } from "vitest";
import type { Curadoria } from "@/lib/preparacao/tipos";
import { gerarCuradoria, type DepsGerar } from "./gerar";
import { historicoDeRoteiros } from "./historico";
import { TIPOS } from "./playbook";

const PAL = ["caimento", "tecido", "bolso", "costura", "brilho", "cintura", "alça", "decote", "manga", "barra", "forro", "zíper", "botão", "gola", "renda", "cor"];
const ABRE = ["Repara", "Sabe", "Quem", "Minha", "Achei", "Testei", "Paguei", "Ninguém", "Finalmente", "Cansada", "Essa", "Comprei", "Olha", "Pra", "Dizem", "Juro"];
const fala = (i: number) => `${ABRE[i % 16]} ${["nesse", "daquele"][Math.floor(i / 16)]} ${PAL[i % 16]} ${PAL[(i + 5 + Math.floor(i / 16)) % 16]} número ${i}`;
const redator = (n: number, extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    nome: "Regata",
    substantivo: "essa regata",
    angulos: ["tecido gelado"],
    contexto: ["dica"],
    ganchos: Array.from({ length: n }, (_, i) => ({ tipo: TIPOS[i % 11].nome, texto: fala(i), headline: `H${i}`, acao: `A${i}` })),
    modulos: Array.from({ length: 12 }, (_, i) => `M${i}: "x"`),
    ctas: ["c1", "c2", "c3", "c4", "c5", "c6"],
    ...extra,
  });
const cur = (): Curadoria => ({
  exemplos: [{ t: "Achado/descoberta", g: "Olha o que eu achei no TikTok Shop hoje cedo", v: 900_000, c: "@laiz", l: "https://tiktok.com/v1" }],
  exemplosDeTodos: [],
  modulosBase: ['Base: "x"'],
  templates: Array.from({ length: 20 }, (_, i) => ({ tipo: "T", texto: `banco ${i} {o}`, headline: "", acao: "", ref: "", link: "", nichos: "MF" })) as Curadoria["templates"],
  ctax: ["cta do banco"],
  formatos: {},
});
const entrada = (extra = {}) => ({
  produto: { id: "p1", nome: "Regata Poliamida", nicho: "Fitness" },
  descricao: "alça fina",
  imagens: [],
  curadoria: cur(),
  historico: [] as string[],
  edicoes: [],
  comCritico: true,
  ganchos: 28,
  limiteRedatorMs: 75_000,
  ...extra,
});
const deps = (chamar: DepsGerar["chamar"]): DepsGerar => ({ chamar, modelo: "m", log: { warn: vi.fn(), info: vi.fn() } });
const ehCritico = (p: string) => p.includes("editora-chefe");

describe("gerarCuradoria (18)", () => {
  it("redator + crítico: 16 escolhidos na ordem da nota, recusados em ganchos_alt antes do banco", async () => {
    const notas: { i: number; nota: number; texto?: string }[] = Array.from({ length: 28 }, (_, i) => ({ i, nota: i % 2 ? 9 : 3 })).sort((a, b) => b.nota - a.nota);
    notas[0] = { ...notas[0], texto: "Afiada pela editora agora" };
    const chamar = vi.fn(async (_m: string, p: string) => (ehCritico(p) ? JSON.stringify({ ganchos: notas }) : redator(28)));
    const r = await gerarCuradoria(entrada(), deps(chamar));
    expect(chamar).toHaveBeenCalledTimes(2);
    expect(r.critico).toBe("ok");
    expect(r.conteudo.ganchos).toHaveLength(16);
    expect(r.conteudo.ganchos[0].texto).toBe("Afiada pela editora agora");
    expect(r.conteudo.ganchos.slice(1, 10).every((g) => Number(g.texto.split(" ").pop()) % 2 === 1)).toBe(true);
    expect(r.conteudo.ganchos_alt[0].origem).toBe("ia");
    expect(r.conteudo.ganchos_alt.at(-1)?.origem).toBe("banco");
    expect(r.conteudo.curtos).toEqual([]);
  });
  it("crítico com índice fora da faixa ou repetido é ignorado", async () => {
    const notas = [{ i: 99, nota: 10 }, { i: 3, nota: 9 }, { i: 3, nota: 8 }, { i: 5, nota: 7 }];
    const chamar = vi.fn(async (_m: string, p: string) => (ehCritico(p) ? JSON.stringify({ ganchos: notas }) : redator(28)));
    const r = await gerarCuradoria(entrada(), deps(chamar));
    expect(r.conteudo.ganchos[0].texto).toBe(fala(3));
    expect(r.conteudo.ganchos[1].texto).toBe(fala(5));
    expect(r.conteudo.ganchos).toHaveLength(16);
    expect(new Set(r.conteudo.ganchos.map((g) => g.texto)).size).toBe(16);
  });
  it("crítico que estoura o tempo não derruba: seleção pela ordem do redator, critico=falhou", async () => {
    const chamar = vi.fn(async (_m: string, p: string) => {
      if (ehCritico(p)) throw new Error("tempo");
      return redator(28);
    });
    const r = await gerarCuradoria(entrada(), deps(chamar));
    expect(r.critico).toBe("falhou");
    expect(r.conteudo.ganchos[0].texto).toBe(fala(0));
    expect(r.conteudo.ganchos).toHaveLength(16);
  });
  it("sem crítico (rota antiga) pede 20 e escolhe 16", async () => {
    const chamar = vi.fn(async (_m: string, p: string) => {
      expect(p).toContain("20 ganchos");
      return redator(20);
    });
    const r = await gerarCuradoria(entrada({ comCritico: false, ganchos: 20 }), deps(chamar));
    expect(chamar).toHaveBeenCalledTimes(1);
    expect(r.critico).toBe("pulado");
    expect(r.conteudo.ganchos).toHaveLength(16);
  });
  it("gancho adaptado do banco leva ref e link do exemplo", async () => {
    const json = JSON.parse(redator(28));
    json.ganchos[0] = { ...json.ganchos[0], texto: "Olha o que eu achei pra treinar sem top", base: 0 };
    const r = await gerarCuradoria(entrada({ comCritico: false }), deps(vi.fn(async () => JSON.stringify(json))));
    expect(r.conteudo.ganchos[0]).toMatchObject({ ref: "@laiz", link: "https://tiktok.com/v1", base: "Olha o que eu achei no TikTok Shop hoje cedo" });
  });
  it("I4: gancho que repete o histórico não aparece nem nas alternativas", async () => {
    const r = await gerarCuradoria(entrada({ comCritico: false, historico: [fala(0)] }), deps(vi.fn(async () => redator(28))));
    expect([...r.conteudo.ganchos, ...r.conteudo.ganchos_alt].map((g) => g.texto)).not.toContain(fala(0));
  });
  it("histórico dela chega ao redator e corta repetição", async () => {
    const chamar = vi.fn(async (_m: string, p: string) => {
      if (!ehCritico(p)) expect(p).toContain(fala(0));
      return ehCritico(p) ? "{}" : redator(28);
    });
    const r = await gerarCuradoria(entrada({ historico: [fala(0)] }), deps(chamar));
    expect(r.conteudo.ganchos.map((g) => g.texto)).not.toContain(fala(0));
  });
  it("redator inútil lança ia_inutil", async () => {
    await expect(gerarCuradoria(entrada(), deps(vi.fn(async () => "não sei")))).rejects.toThrow("ia_inutil");
  });
  it("CTAs do banco só em ctas_alt", async () => {
    const r = await gerarCuradoria(entrada({ comCritico: false }), deps(vi.fn(async () => redator(28))));
    expect(r.conteudo.ctas).toEqual(["c1", "c2", "c3", "c4", "c5", "c6"]);
    expect(r.conteudo.ctas_alt).toEqual(["cta do banco"]);
  });
});

describe("historicoDeRoteiros (18)", () => {
  const rot = (p: string) => ({ nome: p, nicho: "Moda", contexto: [], ganchos: [{ texto: `${p} g1` }, { texto: `${p} g2` }], ganchos_alt: [], modulos: [{ texto: `${p} m1` }], ctas: [`${p} c1`], ctas_alt: [] });
  it("vazio dá []", () => expect(historicoDeRoteiros([])).toEqual([]));
  it("mais recente primeiro, sem repetir, corta em 60", () => {
    expect(historicoDeRoteiros([rot("A"), rot("B")])).toEqual(["A g1", "A g2", "B g1", "B g2", "A m1", "B m1", "A c1", "B c1"]);
    const muitos = Array.from({ length: 30 }, (_, i) => rot(`P${i}`));
    expect(historicoDeRoteiros(muitos)).toHaveLength(60);
    expect(historicoDeRoteiros([rot("A"), rot("A")])).toHaveLength(4);
  });
});

describe("formato no roteiro gerado (28)", () => {
  it("guarda formato, modo e cores; sem formato vira livre", async () => {
    const chamar = vi.fn(async (_m: string, p: string) => (ehCritico(p) ? JSON.stringify({ ganchos: [] }) : redator(28)));
    const r = await gerarCuradoria(entrada({ comCritico: false, formato: { formato: "tres_formas", cores: ["preto"], coresModo: "parte" } }), deps(chamar));
    expect(r.conteudo).toMatchObject({ formato_roteiro: "tres_formas", cores_modo: "parte", cores_roteiro: ["preto"] });
    expect(chamar.mock.calls[0][1]).toContain("FORMATO DESTA GRAVAÇÃO");
    const sem = await gerarCuradoria(entrada({ comCritico: false }), deps(chamar));
    expect(sem.conteudo).toMatchObject({ formato_roteiro: "livre", cores_modo: "nao", cores_roteiro: [] });
  });
});
