// Comandos da migração: backup, gerar, ensaio (Postgres embutido), aplicar (staging/prod pelo MIGRACAO_DB_URL)
// e midia (vídeos e capas do protótipo para o R2).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { carimbo, fazerBackup } from "./backup.ts";
import { lerFontes } from "./fontes.ts";
import { copiarMidia, destinoR2 } from "./midia.ts";
import { compararRelatorio, lerRelatorio, type LinhaRelatorio } from "./relatorio.ts";
import { gerarSql } from "./sql.ts";
import { ErroDeImportacao, type Tabela, transformar } from "./transformar.ts";

const HANDLE = "vanessalopess009";

export async function gerar(opcoes: { backup: string; saida: string }): Promise<{ sql: string; esperado: string }> {
  const plano = transformar(lerFontes(opcoes.backup));
  const rodada = carimbo(new Date());
  mkdirSync(opcoes.saida, { recursive: true });
  const sql = join(opcoes.saida, `importacao-${rodada}.sql`);
  const esperado = join(opcoes.saida, `esperado-${rodada}.json`);
  writeFileSync(sql, gerarSql(plano, { handle: HANDLE, rodada }));
  writeFileSync(esperado, JSON.stringify(plano.esperado, null, 2));
  return { sql, esperado };
}

function imprimir(titulo: string, linhas: LinhaRelatorio[], esperado: Record<Tabela, number>) {
  const c = compararRelatorio(esperado, linhas);
  console.log(`\n${titulo}`);
  console.table(linhas.map((l) => ({ ...l, esperado: esperado[l.tabela as Tabela] })));
  console.log(c.ok ? "comparação: ok" : `comparação: DIFERENÇAS\n- ${c.diferencas.join("\n- ")}`);
  return c.ok;
}

/** Aplica duas vezes no Postgres embutido (com a creator criada) e mostra o relatório das duas. */
export async function ensaio(opcoes: { sql: string; esperado: string }): Promise<boolean> {
  const { subirPostgres, criarCreators } = await import("../test/postgres.ts");
  const { db, parar } = await subirPostgres();
  try {
    await criarCreators(db);
    const sql = readFileSync(opcoes.sql, "utf8");
    const esperado = JSON.parse(readFileSync(opcoes.esperado, "utf8")) as Record<Tabela, number>;
    await db.query(sql);
    const ok1 = imprimir("1ª rodada", await lerRelatorio(db, HANDLE), esperado);
    const antes = (await db.query(`SELECT max(updated_at) AS m FROM (SELECT updated_at FROM videos UNION ALL SELECT updated_at FROM sessoes UNION ALL SELECT updated_at FROM produtos) x`)).rows[0].m;
    await db.query(sql);
    const depois = (await db.query(`SELECT max(updated_at) AS m FROM (SELECT updated_at FROM videos UNION ALL SELECT updated_at FROM sessoes UNION ALL SELECT updated_at FROM produtos) x`)).rows[0].m;
    const ok2 = imprimir("2ª rodada (deve ser igual)", await lerRelatorio(db, HANDLE), esperado);
    const intacto = String(antes) === String(depois);
    console.log(intacto ? "2ª rodada não alterou nenhuma linha" : "ATENÇÃO: a 2ª rodada alterou linhas");
    return ok1 && ok2 && intacto;
  } finally {
    await parar();
  }
}

/** Conecta no banco do MIGRACAO_DB_URL (nunca impresso). */
async function conectar(env: Record<string, string | undefined>): Promise<pg.Client> {
  const url = env.MIGRACAO_DB_URL;
  if (!url) throw new Error("defina MIGRACAO_DB_URL (string de conexão Session pooler) só neste terminal");
  const ca = env.MIGRACAO_DB_CA;
  if (!ca) console.warn("aviso: sem MIGRACAO_DB_CA, a conexão é cifrada mas o certificado do servidor não é conferido");
  const db = new pg.Client({ connectionString: url.replace(/[?&]sslmode=[^&]*/g, ""), ssl: ca ? { ca: readFileSync(ca, "utf8") } : { rejectUnauthorized: false } });
  await db.connect();
  return db;
}

/** Aplica no banco do MIGRACAO_DB_URL e compara com o esperado. */
export async function aplicar(opcoes: { sql: string; esperado: string }, env: Record<string, string | undefined> = process.env): Promise<boolean> {
  const db = await conectar(env);
  try {
    const esperado = JSON.parse(readFileSync(opcoes.esperado, "utf8")) as Record<Tabela, number>;
    await db.query(readFileSync(opcoes.sql, "utf8"));
    return imprimir("relatório", await lerRelatorio(db, HANDLE), esperado);
  } finally {
    await db.end();
  }
}

/** Copia os vídeos e capas do protótipo para o bucket do R2_BUCKET e grava as chaves no banco. */
export async function midia(opcoes: { editados: string; mapa?: string }, env: Record<string, string | undefined> = process.env): Promise<boolean> {
  const r2 = destinoR2(env);
  const db = await conectar(env);
  try {
    const mapa = opcoes.mapa ? (JSON.parse(readFileSync(opcoes.mapa, "utf8")) as Record<string, string>) : undefined;
    const r = await copiarMidia({
      db,
      r2,
      pastaEditados: opcoes.editados,
      handle: HANDLE,
      mapa,
      aoProgredir: (feitos, total) => process.stdout.write(`\r${feitos}/${total}`),
    });
    console.log("");
    if (r.problemas.length) {
      console.log(`nada foi enviado; resolva antes:\n- ${r.problemas.join("\n- ")}`);
      return false;
    }
    console.log(`vídeos enviados: ${r.enviados}; já estavam no R2: ${r.jaExistiam}; capas enviadas: ${r.capas}`);
    return true;
  } finally {
    await db.end();
  }
}

function argumentos(lista: string[]): Record<string, string> {
  const r: Record<string, string> = {};
  for (let i = 0; i < lista.length; i += 2) r[lista[i].replace(/^--/, "")] = lista[i + 1];
  return r;
}

async function principal() {
  const [comando, ...resto] = process.argv.slice(2);
  const a = argumentos(resto);
  const raiz = resolve(fileURLToPath(new URL("../..", import.meta.url)));
  try {
    if (comando === "backup") {
      const { pasta, manifesto } = await fazerBackup({ creatoros: a.creatoros, backupNuvem: a.nuvem }, a.destino ?? join(raiz, "dados"), new Date());
      console.log(`backup em ${pasta} (${manifesto.itens.length} arquivos)`);
    } else if (comando === "gerar") {
      const r = await gerar({ backup: a.backup, saida: a.saida ?? join(raiz, "dados", "migracao") });
      console.log(`SQL: ${r.sql}\nesperado: ${r.esperado}`);
    } else if (comando === "ensaio") {
      process.exitCode = (await ensaio({ sql: a.sql, esperado: a.esperado })) ? 0 : 1;
    } else if (comando === "aplicar") {
      process.exitCode = (await aplicar({ sql: a.sql, esperado: a.esperado })) ? 0 : 1;
    } else if (comando === "midia") {
      process.exitCode = (await midia({ editados: a.editados, mapa: a.mapa })) ? 0 : 1;
    } else {
      console.log("uso: backup | gerar | ensaio | aplicar | midia (veja docs/setup.md)");
      process.exitCode = 2;
    }
  } catch (e) {
    console.error(e instanceof ErroDeImportacao ? e.message : `erro: ${(e as Error).message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) void principal();
