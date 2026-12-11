import { describe, expect, it } from "vitest";
import type { Sessao } from "@/lib/preparacao/tipos";
import { assinatura, desatualizada, materialDaSessao, montarConferencia } from "./conferencia";

const slot = (texto: string, extra = {}) => ({ hist: [{ texto, ...extra }], i: 0 });
const sessao = (o: Partial<Sessao> = {}): Sessao =>
  ({
    id: "s1", status: "preparando", produto_id: "p1",
    ganchos: [slot("Vou amassar esse vestido", { headline: "Teste do AMASSAR" }), slot("Achei que ia marcar")],
    ctas: [slot("Link no carrinho laranja"), slot("Salva pra depois")],
    modulos: [{ texto: "Mostra o tecido", obrig: false }, { texto: "Gira de lado", obrig: false }, { texto: "Não usado", obrig: false }],
    mod_sel: [0, 1],
    ...o,
  }) as Sessao;

describe("material e assinatura (26)", () => {
  it("pega os textos atuais: ganchos, só os módulos escolhidos, CTAs", () => {
    expect(materialDaSessao(sessao())).toEqual({
      ganchos: [{ k: 0, texto: "Vou amassar esse vestido", headline: "Teste do AMASSAR" }, { k: 1, texto: "Achei que ia marcar", headline: "" }],
      modulos: [{ k: 0, texto: "Mostra o tecido" }, { k: 1, texto: "Gira de lado" }],
      ctas: [{ k: 0, texto: "Link no carrinho laranja" }, { k: 1, texto: "Salva pra depois" }],
    });
  });
  it("assinatura muda quando um texto muda; conferência fica desatualizada", () => {
    const a = assinatura(sessao());
    expect(assinatura(sessao())).toBe(a);
    const outra = sessao({ ctas: [slot("Corre que acaba"), slot("Salva pra depois")] });
    expect(assinatura(outra)).not.toBe(a);
    expect(desatualizada({ assinatura: a } as never, sessao())).toBe(false);
    expect(desatualizada({ assinatura: a } as never, outra)).toBe(true);
    expect(desatualizada(undefined, sessao())).toBe(true);
  });
});

describe("montarConferencia (26)", () => {
  const material = materialDaSessao(sessao());
  const av = {
    nota: 6.5,
    justificativa: "Ganchos prendem, mas o corpo não mostra o teste.",
    criterios: [
      { chave: "ganchos" as const, nota: 8, frase: "Prendem." },
      { chave: "entrega" as const, nota: 5, frase: "Falta o teste." },
      { chave: "historia" as const, nota: 6, frase: "Ok." },
      { chave: "ctas" as const, nota: 7, frase: "Bons." },
    ],
    variedade: null,
    problemas: [
      { kind: "ctas" as const, k: 1, problema: "Fraco", prioridade: 1 },
      { kind: "ganchos" as const, k: 0, problema: "Promete teste sem módulo", prioridade: 3 },
      { kind: "modulos" as const, k: 9, problema: "não existe", prioridade: 2 },
    ],
    faltam: [{ gancho: 0, falta: "Módulo do teste do amassado" }],
    marcas: [{ kind: "ganchos" as const, k: 0, papel: "abre", exige: "teste do amassado" }],
  };
  it("ordena por prioridade, marca a que mais sobe a nota, ignora índice que não existe e junta módulos novos", () => {
    const c = montarConferencia(av, { sugestoes: [
      { kind: "ganchos", k: 0, texto: "Vou amassar e soltar", headline: "", porque: "Mais direto" },
      { kind: "ctas", k: 1, texto: "Salva e me conta", porque: "Pede ação" },
      { kind: "modulos", k: 9, texto: "x", porque: "y" },
    ], novosModulos: [{ texto: "Amassa na mão e solta", porque: "Entrega o teste do gancho 1" }] }, material, 1000, "sig");
    expect(c.nota).toBe(6.5);
    expect(c.sugestoes.map((s) => [s.kind, s.k, s.ganho])).toEqual([["ganchos", 0, true], ["ctas", 1, false], ["modulos", null, false]]);
    expect(c.sugestoes[0]).toMatchObject({ atual: "Vou amassar esse vestido", texto: "Vou amassar e soltar", estado: "aberta" });
    expect(c.sugestoes[2]).toMatchObject({ kind: "modulos", k: null, texto: "Amassa na mão e solta", atual: "" });
    expect(c.marcas).toEqual([{ kind: "ganchos", k: 0, papel: "abre", exige: "teste do amassado" }]);
    expect(c).toMatchObject({ em: 1000, assinatura: "sig", parcial: false });
  });
  it("I2: ids das sugestões são únicos por conferência", () => {
    const sug = { sugestoes: [{ kind: "ganchos" as const, k: 0, texto: "Outro", headline: "", porque: "p" }], novosModulos: [{ texto: "M", porque: "p" }] };
    const a = montarConferencia(av, sug, material, 1000, "sig").sugestoes.map((x) => x.id);
    const b = montarConferencia(av, sug, material, 2000, "sig").sugestoes.map((x) => x.id);
    expect(new Set([...a, ...b]).size).toBe(4);
  });
  it("sem sugestor: nota e problemas, parcial", () => {
    const c = montarConferencia(av, null, material, 1000, "sig");
    expect(c.parcial).toBe(true);
    expect(c.sugestoes).toEqual([]);
    expect(c.problemas.map((p) => p.k)).toEqual([0, 1]);
  });
});

describe("lerConferencia (29)", () => {
  it("só aceita o formato esperado", async () => {
    const { lerConferencia } = await import("./conferencia");
    expect(lerConferencia({ nota: "x" })).toBeNull();
    expect(lerConferencia(null)).toBeNull();
    const c = montarConferencia(
      { nota: 6, justificativa: "j", criterios: [{ chave: "ganchos", nota: 6, frase: "f" }], variedade: null, problemas: [{ kind: "ganchos", k: 0, problema: "p", prioridade: 2 }], faltam: [], marcas: [{ kind: "ganchos", k: 0, papel: "abre", exige: null }] },
      { sugestoes: [{ kind: "ganchos", k: 0, texto: "novo", porque: "p" }], novosModulos: [{ texto: "M", porque: "p" }] },
      materialDaSessao(sessao()),
      1000,
      "sig",
    );
    expect(lerConferencia(JSON.parse(JSON.stringify(c)))).toEqual(c);
  });
});

describe("tamanhos fora da conferência (30)", () => {
  it("o módulo obrigatório (tamanhos, o app monta) não vai para a IA", () => {
    const s = sessao({ modulos: [{ texto: "Tecido leve", obrig: false }, { texto: "Tamanhos: veste do P ao GG", obrig: true }], mod_sel: [0, 1] } as Partial<Sessao>);
    expect(materialDaSessao(s).modulos.map((m) => m.k)).toEqual([0]);
  });
});
