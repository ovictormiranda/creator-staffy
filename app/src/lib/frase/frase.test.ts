// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  obterFrase,
  tipoDoDia,
  versiculoDoDia,
  type DepsFrase,
  type Frase,
} from "./frase";
import { RESERVA } from "./reserva";
import { VERSICULOS } from "./versiculos";

function montar(
  opcoes: { guardada?: Frase | null; resposta?: string | Error } = {},
) {
  let guardada: Frase | null = opcoes.guardada ?? null;
  const deps: DepsFrase = {
    ler: vi.fn(async () => guardada),
    gravar: vi.fn(async (...a: [string, Frase]) => {
      guardada ??= a[1];
    }),
    ia: vi.fn(async () => {
      if (opcoes.resposta instanceof Error) throw opcoes.resposta;
      return (
        opcoes.resposta ??
        '{"texto":"Constância vence talento que não aparece.","aplicacao":"Grave hoje mesmo que pouco."}'
      );
    }),
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
  return deps;
}
const diaDo = (t: "motivacional" | "inspiracional" | "versiculo") => {
  for (let d = 1; d <= 9; d++) {
    const dia = `2026-12-0${d}`;
    if (tipoDoDia(dia) === t) return dia;
  }
  throw new Error("sem dia");
};

describe("rodízio", () => {
  it("três dias seguidos têm os três tipos; o mesmo dia é sempre igual", () => {
    expect(
      new Set(["2026-12-01", "2026-12-02", "2026-12-03"].map(tipoDoDia)).size,
    ).toBe(3);
    expect(tipoDoDia("2026-12-02")).toBe(tipoDoDia("2026-12-02"));
  });
  it("versículos não se repetem até a lista acabar", () => {
    const dias: string[] = [];
    for (let i = 0; dias.length < VERSICULOS.length; i++) {
      const d = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
      if (tipoDoDia(d) === "versiculo") dias.push(d);
    }
    expect(new Set(dias.map((d) => versiculoDoDia(d).ref)).size).toBe(
      VERSICULOS.length,
    );
  });
});

describe("obterFrase", () => {
  it("frase já guardada não chama a IA", async () => {
    const f: Frase = {
      dia: "2026-12-02",
      tipo: "motivacional",
      texto: "x",
      referencia: null,
      aplicacao: "y",
    };
    const d = montar({ guardada: f });
    expect(await obterFrase("c", "2026-12-02", d)).toEqual(f);
    expect(d.ia).not.toHaveBeenCalled();
  });
  it("gera, grava e devolve o que ficou guardado", async () => {
    const dia = diaDo("motivacional");
    const d = montar();
    const f = await obterFrase("c", dia, d);
    expect(f).toEqual({
      dia,
      tipo: "motivacional",
      texto: "Constância vence talento que não aparece.",
      referencia: null,
      aplicacao: "Grave hoje mesmo que pouco.",
    });
    expect(d.gravar).toHaveBeenCalledTimes(1);
  });
  it("versículo: o texto vem sempre da lista, mesmo se a IA devolver outro", async () => {
    const dia = diaDo("versiculo");
    const d = montar({
      resposta:
        '{"texto":"versículo inventado","aplicacao":"Entregue o dia antes de gravar."}',
    });
    const f = await obterFrase("c", dia, d);
    expect(f.texto).toBe(versiculoDoDia(dia).texto);
    expect(f.referencia).toBe(versiculoDoDia(dia).ref);
    expect(f.aplicacao).toBe("Entregue o dia antes de gravar.");
  });
  it.each([
    ["JSON inválido", "não é json"],
    [
      "frase com autor",
      '{"texto":"Sonhe grande. — Walt Disney","aplicacao":"a"}',
    ],
    [
      "texto longo demais",
      JSON.stringify({ texto: "a".repeat(300), aplicacao: "b" }),
    ],
    ["IA fora do ar", new Error("timeout")],
  ])("%s → frase de reserva", async (_n, resposta) => {
    const dia = diaDo("inspiracional");
    const f = await obterFrase("c", dia, montar({ resposta }));
    expect(
      RESERVA.some((r) => r.texto === f.texto && r.aplicacao === f.aplicacao),
    ).toBe(true);
    expect(f.referencia).toBeNull();
  });
  it("versículo com IA fora do ar mantém o versículo e usa uma aplicação de reserva", async () => {
    const dia = diaDo("versiculo");
    const f = await obterFrase("c", dia, montar({ resposta: new Error("x") }));
    expect(f.texto).toBe(versiculoDoDia(dia).texto);
    expect(f.aplicacao.length).toBeGreaterThan(20);
  });
});

describe("lista de versículos", () => {
  it("refs únicas, sem notas de rodapé, aspas equilibradas, frases completas", () => {
    expect(new Set(VERSICULOS.map((v) => v.ref)).size).toBe(VERSICULOS.length);
    for (const v of VERSICULOS) {
      expect(v.ref).toMatch(/^[1-3]? ?[A-ZÁÉÍÓÚ][\p{L} ]+ \d+:\d+$/u);
      expect(v.texto).not.toMatch(/rascunho|NU |TR |A palavra/);
      expect((v.texto.match(/“/g) ?? []).length).toBe(
        (v.texto.match(/”/g) ?? []).length,
      );
      expect(v.texto).toMatch(/^[A-ZÁÉÍÓÚÂÊÔ“]/);
      expect(v.texto).toMatch(/[.!?”]$/);
    }
  });
});
