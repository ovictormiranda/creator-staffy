// Roda os testes de banco num Postgres 17 embutido: aplica o calço do Supabase, as migrações em ordem
// e cada supabase/tests/*.test.sql numa transação própria (desfeita no fim). Sai com erro na primeira falha.
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const ler = (...p) => readFileSync(join(RAIZ, ...p), "utf8");
const dir = join(tmpdir(), `cs-db-test-${process.pid}`);
const pg = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "postgres", port: 54000 + (process.pid % 900), persistent: false, onLog: () => {}, onError: () => {} });

let falhou = false;
try {
  await pg.initialise();
  await pg.start();
  const db = pg.getPgClient();
  await db.connect();
  await db.query(ler("tests", "shim.sql"));
  for (const m of readdirSync(join(RAIZ, "migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    await db.query(ler("migrations", m));
    console.log(`migração ok: ${m}`);
  }
  for (const t of readdirSync(join(RAIZ, "tests")).filter((f) => f.endsWith(".test.sql")).sort()) {
    try {
      await db.query("BEGIN");
      await db.query(ler("tests", t));
      console.log(`✓ ${t}`);
    } catch (e) {
      falhou = true;
      console.error(`✗ ${t}: ${e.message}`);
    } finally {
      await db.query("ROLLBACK").catch(() => {});
      await db.query("RESET ROLE").catch(() => {});
    }
  }
  await db.end();
} catch (e) {
  falhou = true;
  console.error(`erro ao preparar o banco: ${e.message}`);
} finally {
  await pg.stop().catch(() => {});
  rmSync(dir, { recursive: true, force: true });
}
process.exitCode = falhou ? 1 : 0;
