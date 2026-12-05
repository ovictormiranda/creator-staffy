import type { Cenario, Take } from "@/lib/preparacao/regras";
import {
  anterior,
  partesDe,
  passo,
  primeiroNaoFeito,
  proximo,
  trocarCenario,
  trocarParte,
} from "./navegacao";

const t = (k: string): Take => ({ k, n: k, it: { texto: `fala ${k}` } });
const cen = (nome: string, g: string[], m: string[], c: string[]): Cenario => ({
  nome,
  g: g.map(t),
  m: m.map(t),
  c: c.map(t),
  u: [],
});
const PLANO = [
  cen("1", ["G1", "G2"], ["M1"], ["F1"]),
  cen("2", ["G3"], [], ["F2"]),
];
const UNICO: Cenario[] = [
  { nome: "Provador", g: [], m: [], c: [], u: [], cenas: [t("b0"), t("b1")] },
];

it("partes do cenário, na ordem e sem as vazias", () => {
  expect(partesDe(PLANO[0])).toEqual(["gancho", "corpo", "final"]);
  expect(partesDe(PLANO[1])).toEqual(["gancho", "final"]);
  expect(partesDe(UNICO[0])).toEqual(["cena"]);
});

it("passo traz o take e o total da parte", () => {
  const p = passo(PLANO, { cenario: 1, parte: "gancho", i: 1 });
  expect(p.take.k).toBe("G2");
  expect(p.total).toBe(2);
});

it("próximo segue a parte, depois a próxima parte, depois o próximo cenário", () => {
  expect(proximo(PLANO, { cenario: 1, parte: "gancho", i: 0 })).toEqual({
    cenario: 1,
    parte: "gancho",
    i: 1,
  });
  expect(proximo(PLANO, { cenario: 1, parte: "gancho", i: 1 })).toEqual({
    cenario: 1,
    parte: "corpo",
    i: 0,
  });
  expect(proximo(PLANO, { cenario: 1, parte: "final", i: 0 })).toEqual({
    cenario: 2,
    parte: "gancho",
    i: 0,
  });
  expect(proximo(PLANO, { cenario: 2, parte: "final", i: 0 })).toBeNull();
});

it("anterior volta pelo mesmo caminho", () => {
  expect(anterior(PLANO, { cenario: 2, parte: "gancho", i: 0 })).toEqual({
    cenario: 1,
    parte: "final",
    i: 0,
  });
  expect(anterior(PLANO, { cenario: 1, parte: "corpo", i: 0 })).toEqual({
    cenario: 1,
    parte: "gancho",
    i: 1,
  });
  expect(anterior(PLANO, { cenario: 1, parte: "gancho", i: 0 })).toBeNull();
});

it("troca de parte pula as vazias; troca de cenário vai ao começo", () => {
  expect(trocarParte(PLANO, { cenario: 2, parte: "gancho", i: 0 }, 1)).toEqual({
    cenario: 2,
    parte: "final",
    i: 0,
  });
  expect(
    trocarParte(PLANO, { cenario: 2, parte: "final", i: 0 }, 1),
  ).toBeNull();
  expect(trocarParte(PLANO, { cenario: 1, parte: "final", i: 0 }, -1)).toEqual({
    cenario: 1,
    parte: "corpo",
    i: 0,
  });
  expect(trocarCenario(PLANO, { cenario: 1, parte: "corpo", i: 0 }, 1)).toEqual(
    { cenario: 2, parte: "gancho", i: 0 },
  );
  expect(
    trocarCenario(PLANO, { cenario: 1, parte: "gancho", i: 0 }, -1),
  ).toBeNull();
});

it("começa no primeiro take ainda não feito", () => {
  expect(primeiroNaoFeito(PLANO, { G1: true, G2: true })).toEqual({
    cenario: 1,
    parte: "corpo",
    i: 0,
  });
  expect(primeiroNaoFeito(PLANO, {})).toEqual({
    cenario: 1,
    parte: "gancho",
    i: 0,
  });
  const tudo = Object.fromEntries(
    ["G1", "G2", "M1", "F1", "G3", "F2"].map((k) => [k, true]),
  );
  expect(primeiroNaoFeito(PLANO, tudo)).toEqual({
    cenario: 2,
    parte: "final",
    i: 0,
  });
});

it("vídeo único anda pelas cenas", () => {
  expect(proximo(UNICO, { cenario: 1, parte: "cena", i: 0 })).toEqual({
    cenario: 1,
    parte: "cena",
    i: 1,
  });
  expect(proximo(UNICO, { cenario: 1, parte: "cena", i: 1 })).toBeNull();
  expect(passo(UNICO, { cenario: 1, parte: "cena", i: 1 }).take.k).toBe("b1");
});
