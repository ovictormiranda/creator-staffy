import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type pg from "pg";
import { criarCreators, subirPostgres } from "../test/postgres.ts";
import { copiarMidia, type DestinoMidia } from "./midia.ts";

let db: pg.Client;
let parar: () => Promise<void>;
beforeAll(async () => {
  ({ db, parar } = await subirPostgres());
});
afterAll(async () => parar());

function r2Falso(): DestinoMidia & { objetos: Map<string, number>; colocados: string[] } {
  const objetos = new Map<string, number>();
  const colocados: string[] = [];
  return {
    objetos,
    colocados,
    tamanho: async (chave) => objetos.get(chave) ?? null,
    colocar: async (chave, arquivo, _tipo) => {
      colocados.push(chave);
      objetos.set(chave, (await import("node:fs")).statSync(arquivo).size);
    },
  };
}

async function preparar(arquivos: Record<string, string>) {
  await db.query(`TRUNCATE public.videos, public.sessoes, public.produtos, public.membros, public.creators CASCADE`);
  await db.query(`DELETE FROM auth.users`);
  const { creatorVanessa } = await criarCreators(db);
  const p = await db.query(`INSERT INTO produtos (creator_id, slug, nome, legado_id) VALUES ($1, 'vestido', 'Vestido', 'vestido') RETURNING id`, [creatorVanessa]);
  const s = await db.query(`INSERT INTO sessoes (creator_id, produto_id, status, legado_id) VALUES ($1, $2, 'feita', 's1') RETURNING id`, [creatorVanessa, p.rows[0].id]);
  const ids: string[] = [];
  for (const [legado, arquivo] of [["s1_01", "v-01"], ["s1_02", "v-02"]]) {
    const v = await db.query(`INSERT INTO videos (creator_id, sessao_id, legado_id, legado) VALUES ($1, $2, $3, $4) RETURNING id`, [
      creatorVanessa,
      s.rows[0].id,
      legado,
      JSON.stringify({ arquivo }),
    ]);
    ids.push(v.rows[0].id);
  }
  const raiz = mkdtempSync(join(tmpdir(), "editados-"));
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    mkdirSync(join(raiz, caminho, ".."), { recursive: true });
    writeFileSync(join(raiz, caminho), conteudo);
  }
  return { creator: creatorVanessa, sessao: s.rows[0].id as string, ids, raiz };
}

describe("copiarMidia", () => {
  it("envia vídeos e capas, grava as chaves e não reenvia na 2ª rodada", async () => {
    const { creator, sessao, ids, raiz } = await preparar({
      "2026-11-25/vestido/v-01.mp4": "aaaa",
      "2026-11-25/vestido/capas/v-01.jpg": "c",
      "2026-11-25/vestido/app/v-02.mp4": "bb",
    });
    const r2 = r2Falso();
    const r = await copiarMidia({ db, r2, pastaEditados: raiz, handle: "vanessalopess009" });
    expect(r).toEqual({ enviados: 2, jaExistiam: 0, capas: 1, problemas: [] });
    const linhas = await db.query(`SELECT id, r2_key, capa_r2_key FROM videos ORDER BY legado_id`);
    expect(linhas.rows).toEqual([
      { id: ids[0], r2_key: `c/${creator}/final/${sessao}/${ids[0]}.mp4`, capa_r2_key: `c/${creator}/capas/${sessao}/${ids[0]}.jpg` },
      { id: ids[1], r2_key: `c/${creator}/final/${sessao}/${ids[1]}.mp4`, capa_r2_key: null },
    ]);
    expect(r2.objetos.get(`c/${creator}/final/${sessao}/${ids[0]}.mp4`)).toBe(4);

    r2.colocados.length = 0;
    const r2a = await copiarMidia({ db, r2, pastaEditados: raiz, handle: "vanessalopess009" });
    expect(r2a).toEqual({ enviados: 0, jaExistiam: 2, capas: 0, problemas: [] });
    expect(r2.colocados).toEqual([]);
  });

  it("com algum problema, nada é enviado nem gravado", async () => {
    const { raiz } = await preparar({ "2026-11-25/vestido/v-01.mp4": "aaaa" });
    const r2 = r2Falso();
    const r = await copiarMidia({ db, r2, pastaEditados: raiz, handle: "vanessalopess009" });
    expect(r.problemas).toHaveLength(1);
    expect(r.enviados).toBe(0);
    expect(r2.colocados).toEqual([]);
    expect((await db.query(`SELECT count(*)::int AS n FROM videos WHERE r2_key IS NOT NULL`)).rows[0].n).toBe(0);
  });

  it("não mexe em vídeos de outra creator", async () => {
    const { raiz } = await preparar({ "2026-11-25/vestido/v-01.mp4": "a", "2026-11-25/vestido/v-02.mp4": "b" });
    const r2 = r2Falso();
    const outra = (await db.query(`SELECT id FROM creators WHERE handle = 'outra'`)).rows[0].id;
    const s = await db.query(`INSERT INTO sessoes (creator_id, status, legado_id) VALUES ($1, 'feita', 's9') RETURNING id`, [outra]);
    await db.query(`INSERT INTO videos (creator_id, sessao_id, legado_id, legado) VALUES ($1, $2, 's9_01', '{"arquivo":"v-01"}')`, [outra, s.rows[0].id]);
    const r = await copiarMidia({ db, r2, pastaEditados: raiz, handle: "vanessalopess009" });
    expect(r.enviados).toBe(2);
    expect((await db.query(`SELECT r2_key FROM videos WHERE creator_id = $1`, [outra])).rows[0].r2_key).toBeNull();
  });
});
