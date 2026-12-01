// Postgres 17 embutido com o calço do Supabase e todas as migrações, como nos testes de supabase/.
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";
import type pg from "pg";

const SUPABASE = fileURLToPath(new URL("../../supabase/", import.meta.url));

export async function subirPostgres(): Promise<{ db: pg.Client; parar: () => Promise<void> }> {
  const porta = 55000 + Math.floor(Math.random() * 4000);
  const instancia = new EmbeddedPostgres({
    databaseDir: mkdtempSync(join(tmpdir(), "mig-pg-")),
    user: "postgres",
    password: "postgres",
    port: porta,
    persistent: false,
    onLog: () => {},
    onError: () => {},
  });
  await instancia.initialise();
  await instancia.start();
  const db = instancia.getPgClient();
  await db.connect();
  await db.query(readFileSync(join(SUPABASE, "tests", "shim.sql"), "utf8"));
  for (const m of readdirSync(join(SUPABASE, "migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    await db.query(readFileSync(join(SUPABASE, "migrations", m), "utf8"));
  }
  return {
    db,
    parar: async () => {
      await db.end();
      await instancia.stop();
    },
  };
}

/** Cria a creator da Vanessa (e a dona) e outra creator com outra dona, para conferir isolamento. */
export async function criarCreators(db: pg.Client) {
  const vanessa = "aaaaaaaa-1111-0000-0000-000000000001";
  const outra = "bbbbbbbb-1111-0000-0000-000000000001";
  await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, 'v@t'), ($2, 'o@t') ON CONFLICT DO NOTHING`, [vanessa, outra]);
  const c1 = await db.query(`INSERT INTO creators (nome, handle) VALUES ('Vanessa', 'vanessalopess009') RETURNING id`);
  const c2 = await db.query(`INSERT INTO creators (nome, handle) VALUES ('Outra', 'outra') RETURNING id`);
  await db.query(`INSERT INTO membros VALUES ($1, $2, 'dona'), ($3, $4, 'dona')`, [c1.rows[0].id, vanessa, c2.rows[0].id, outra]);
  return { creatorVanessa: c1.rows[0].id as string, userVanessa: vanessa, userOutra: outra };
}
