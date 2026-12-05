import {
  esquemaMarcaTake,
  marcarBoa,
  nomeDoArquivo,
  proximaTentativa,
  type MarcaTake,
} from "./tentativas";

const M: MarcaTake = {
  jeito: 1,
  cenario: 1,
  parte: "gancho",
  k: "g3",
  n: "G3",
  tentativa: 1,
  boa: false,
};

it("nome do arquivo do take", () => {
  expect(
    nomeDoArquivo(
      { cenario: 1, parte: "gancho", n: "G3", tentativa: 2 },
      "video/mp4;codecs=avc1",
    ),
  ).toBe("c1-gancho-G3-t2.mp4");
  expect(
    nomeDoArquivo(
      { cenario: 2, parte: "final", n: "F1", tentativa: 1 },
      "video/webm",
    ),
  ).toBe("c2-final-F1-t1.webm");
  expect(
    nomeDoArquivo(
      { cenario: 1, parte: "cena", n: "1. Abertura", tentativa: 3 },
      "video/mp4",
    ),
  ).toBe("c1-cena-1-abertura-t3.mp4");
});

it("próxima tentativa conta só o mesmo take", () => {
  const ex = [
    { k: "g3", tentativa: 1 },
    { k: "g3", tentativa: 2 },
    { k: "g4", tentativa: 1 },
  ];
  expect(proximaTentativa(ex, "g3")).toBe(3);
  expect(proximaTentativa(ex, "g9")).toBe(1);
});

it("uma boa por take", () => {
  const l = [
    { id: "a", marca: { ...M, tentativa: 1, boa: true } },
    { id: "b", marca: { ...M, tentativa: 2 } },
    { id: "c", marca: { ...M, k: "g4", n: "G4", boa: true } },
  ];
  const r = marcarBoa(l, "b");
  expect(r.map((x) => [x.id, x.marca.boa])).toEqual([
    ["a", false],
    ["b", true],
    ["c", true],
  ]);
});

it("esquema da marca recusa o que foge do formato", () => {
  expect(esquemaMarcaTake.safeParse(M).success).toBe(true);
  expect(
    esquemaMarcaTake.safeParse({
      ...M,
      largura: 2160,
      mbps: 39.8,
      incompleta: true,
    }).success,
  ).toBe(true);
  expect(esquemaMarcaTake.safeParse({ ...M, extra: 1 }).success).toBe(false);
  expect(esquemaMarcaTake.safeParse({ ...M, tentativa: 0 }).success).toBe(
    false,
  );
  expect(esquemaMarcaTake.safeParse({ ...M, parte: "outra" }).success).toBe(
    false,
  );
  expect(esquemaMarcaTake.safeParse({ ...M, n: "x".repeat(41) }).success).toBe(
    false,
  );
});
