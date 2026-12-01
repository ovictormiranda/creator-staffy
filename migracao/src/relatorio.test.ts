import type pg from "pg";
import { backupFixture } from "../test/fixtures.ts";
import { criarCreators, subirPostgres } from "../test/postgres.ts";
import { aplicar } from "./cli.ts";
import { lerFontes } from "./fontes.ts";
import { compararRelatorio, lerRelatorio } from "./relatorio.ts";
import { gerarSql } from "./sql.ts";
import { TABELAS, transformar } from "./transformar.ts";

const zeros = Object.fromEntries(TABELAS.map((t) => [t, 0])) as Record<(typeof TABELAS)[number], number>;

it("compara: acusa tabela faltando e contagem diferente", () => {
  const esperado = { ...zeros, sessoes: 2, videos: 3 };
  const obtido = TABELAS.filter((t) => t !== "gmv").map((t) => ({ tabela: t, total: 0, ativos: t === "videos" ? 2 : esperado[t], excluidos: 0 }));
  const r = compararRelatorio(esperado, obtido);
  expect(r.ok).toBe(false);
  expect([...r.diferencas].sort()).toEqual(["gmv: não veio no relatório", "videos: esperado 3, no banco 2"]);
  const certo = compararRelatorio(esperado, TABELAS.map((t) => ({ tabela: t, total: esperado[t], ativos: esperado[t], excluidos: 0 })));
  expect(certo).toEqual({ ok: true, diferencas: [] });
});

describe("no Postgres", () => {
  let db: pg.Client;
  let parar: () => Promise<void>;
  beforeAll(async () => ({ db, parar } = await subirPostgres()));
  afterAll(async () => parar());

  it("conta ativos e excluídos separadamente, por tabela", async () => {
    await criarCreators(db);
    const p1 = transformar(lerFontes((await backupFixture()).pasta));
    await db.query(gerarSql(p1, { handle: "vanessalopess009", rodada: "1" }));
    const p2 = transformar(lerFontes((await backupFixture({ semPost: "s1_02" })).pasta));
    await db.query(gerarSql(p2, { handle: "vanessalopess009", rodada: "2" }));
    const r = await lerRelatorio(db, "vanessalopess009");
    expect(r.map((x) => x.tabela).sort()).toEqual([...TABELAS].sort());
    expect(r.find((x) => x.tabela === "videos")).toEqual({ tabela: "videos", total: 3, ativos: 2, excluidos: 1 });
    expect(compararRelatorio(p2.esperado, r).ok).toBe(true);
  });
});

it("aplicar sem MIGRACAO_DB_URL: erro sem tentar conectar", async () => {
  await expect(aplicar({ sql: "x.sql", esperado: "x.json" }, {})).rejects.toThrow(/MIGRACAO_DB_URL/);
});
