import type pg from "pg";
import { backupFixture } from "../test/fixtures.ts";
import { criarCreators, subirPostgres } from "../test/postgres.ts";
import { lerFontes } from "./fontes.ts";
import { gerarSql, lit } from "./sql.ts";
import { transformar, TABELAS, type Plano } from "./transformar.ts";

let db: pg.Client;
let parar: () => Promise<void>;
beforeAll(async () => {
  ({ db, parar } = await subirPostgres());
});
afterAll(async () => parar());

async function plano(opcoes: Parameters<typeof backupFixture>[0] = {}): Promise<Plano> {
  return transformar(lerFontes((await backupFixture(opcoes)).pasta));
}
const sql = (p: Plano) => gerarSql(p, { handle: "vanessalopess009", rodada: "teste" });

async function contagens(): Promise<Record<string, { ativos: number; total: number }>> {
  const r: Record<string, { ativos: number; total: number }> = {};
  for (const t of TABELAS) {
    const filtro = t === "referencias" ? "creator_id IS NULL" : "creator_id = (SELECT id FROM creators WHERE handle = 'vanessalopess009')";
    const temDeleted = t !== "eventos";
    const q = await db.query(
      `SELECT count(*)::int AS total, ${temDeleted ? "count(*) FILTER (WHERE deleted_at IS NULL)::int" : "count(*)::int"} AS ativos FROM public.${t} WHERE ${filtro}`,
    );
    r[t] = q.rows[0];
  }
  return r;
}

async function limpar() {
  await db.query(`TRUNCATE public.eventos, public.videos, public.sessoes, public.amostras, public.agenda, public.roteiros,
    public.desempenho_videos, public.respostas_roteiro, public.produtos, public.gmv, public.comentarios, public.documentos_legado,
    public.dna_docs, public.referencias, public.membros, public.creators CASCADE`);
  await db.query(`DELETE FROM auth.users`);
}

beforeEach(async () => limpar());

it("lit: ida e volta pelo Postgres sem mudar nada", async () => {
  for (const v of ["d'água", "$$ cifrão $tag$", "barra \\ invertida", "emoji 😍", "linha\nnova\ttab", ""]) {
    const r = await db.query(`SELECT ${lit(v)}::text AS v`);
    expect(r.rows[0].v).toBe(v);
  }
  const j = await db.query(`SELECT ${lit({ a: "x'y", b: [1, "😍\n"] })}::jsonb AS v`);
  expect(j.rows[0].v).toEqual({ a: "x'y", b: [1, "😍\n"] });
});

it("aplica: contagens = esperado; aplicar de novo não muda nenhuma linha", async () => {
  await criarCreators(db);
  const p = await plano();
  await db.query(sql(p));
  const c1 = await contagens();
  for (const t of TABELAS) expect([t, c1[t].ativos]).toEqual([t, p.esperado[t]]);
  const antes = await db.query(`SELECT 'v' AS t, legado_id, updated_at FROM videos UNION ALL SELECT 's', legado_id, updated_at FROM sessoes UNION ALL SELECT 'p', legado_id, updated_at FROM produtos ORDER BY 1, 2`);
  await db.query(sql(p));
  const depois = await db.query(`SELECT 'v' AS t, legado_id, updated_at FROM videos UNION ALL SELECT 's', legado_id, updated_at FROM sessoes UNION ALL SELECT 'p', legado_id, updated_at FROM produtos ORDER BY 1, 2`);
  expect(depois.rows).toEqual(antes.rows);
  expect(await contagens()).toEqual(c1);
});

it("textos chegam idênticos e as edições guardam a data original", async () => {
  await criarCreators(db);
  await db.query(sql(await plano()));
  const s = await db.query(`SELECT roteiro FROM sessoes WHERE legado_id = 's1'`);
  expect(s.rows[0].roteiro.ganchos[0].hist[0].texto).toBe("Gancho 'aspas' e $$ cifrão");
  const e = await db.query(`SELECT criado_em, depois, user_id FROM eventos WHERE legado_id LIKE 'sessao:s1:edicao:1795485682737:%'`);
  expect(new Date(e.rows[0].criado_em).getTime()).toBe(1795485682737);
  expect(e.rows[0].depois).toBe("C 😍\nlinha");
  expect(e.rows[0].user_id).toBe("aaaaaaaa-1111-0000-0000-000000000001");
});

it("backup novo sem um post: o vídeo fica excluído (lógico) e as edições dele continuam", async () => {
  await criarCreators(db);
  await db.query(sql(await plano()));
  await db.query(sql(await plano({ semPost: "s1_01" })));
  const v = await db.query(`SELECT deleted_at FROM videos WHERE legado_id = 's1_01'`);
  expect(v.rows[0].deleted_at).not.toBeNull();
  const e = await db.query(`SELECT count(*)::int AS n FROM eventos WHERE legado_id LIKE 'post:s1_01:%'`);
  expect(e.rows[0].n).toBe(2);
  const outros = await db.query(`SELECT count(*)::int AS n FROM videos WHERE deleted_at IS NULL`);
  expect(outros.rows[0].n).toBe(2);
});

it("sem a creator: erro claro e nada gravado", async () => {
  await expect(db.query(sql(await plano()))).rejects.toThrow(/creator vanessalopess009 não encontrada/);
  await db.query("ROLLBACK").catch(() => {});
  const r = await db.query(`SELECT (SELECT count(*) FROM produtos) + (SELECT count(*) FROM referencias) + (SELECT count(*) FROM eventos) AS n`);
  expect(Number(r.rows[0].n)).toBe(0);
});

it("dna_docs: perfil igual não cria versão; perfil alterado cria a versão 2 e mantém a 1", async () => {
  await criarCreators(db);
  await db.query(sql(await plano()));
  await db.query(sql(await plano()));
  let r = await db.query(`SELECT versao FROM dna_docs WHERE tipo = 'perfil' ORDER BY versao`);
  expect(r.rows.map((x) => x.versao)).toEqual([1]);
  await db.query(sql(await plano({ perfil: "# Perfil\nTom novo." })));
  r = await db.query(`SELECT versao, conteudo FROM dna_docs WHERE tipo = 'perfil' ORDER BY versao`);
  expect(r.rows.map((x) => x.versao)).toEqual([1, 2]);
  expect(r.rows[1].conteudo).toBe("# Perfil\nTom novo.");
});

it("a dona de outra creator não vê nada da Vanessa", async () => {
  const { userOutra } = await criarCreators(db);
  await db.query(sql(await plano()));
  await db.query("BEGIN");
  await db.query(`SELECT testes.como($1)`, [userOutra]);
  for (const t of TABELAS.filter((x) => x !== "referencias")) {
    const r = await db.query(`SELECT count(*)::int AS n FROM public.${t}`);
    expect([t, r.rows[0].n]).toEqual([t, 0]);
  }
  await db.query("ROLLBACK");
});

it("edições: se o protótipo apara a lista entre backups, a edição nova não se perde", async () => {
  await criarCreators(db);
  const f1 = lerFontes((await backupFixture()).pasta);
  const s1 = f1.nuvem.sessoes[0] as { edicoes: Record<string, unknown>[] };
  s1.edicoes = [
    { acao: "trocar", kind: "ganchos", slot: 0, antes: "A0", depois: "A", ts: 1795400000001 },
    { acao: "trocar", kind: "ganchos", slot: 0, antes: "A", depois: "B", ts: 1795400000002 },
  ];
  await db.query(sql(transformar(f1)));
  const f2 = lerFontes((await backupFixture()).pasta);
  (f2.nuvem.sessoes[0] as { edicoes: Record<string, unknown>[] }).edicoes = [
    { acao: "trocar", kind: "ganchos", slot: 0, antes: "A", depois: "B", ts: 1795400000002 },
    { acao: "trocar", kind: "ganchos", slot: 0, antes: "B", depois: "C novo", ts: 1795400000003 },
  ];
  const p2 = transformar(f2);
  await db.query(sql(p2));
  const r = await db.query(`SELECT depois FROM eventos WHERE alvo_tipo = 'sessao.ganchos' AND alvo_id = 's1#0' ORDER BY criado_em`);
  expect(r.rows.map((x) => x.depois)).toEqual(["A", "B", "C novo"]);
});

it("relatório fecha ok na virada mesmo com versão nova do perfil e edições de um post que sumiu", async () => {
  const { compararRelatorio, lerRelatorio } = await import("./relatorio.ts");
  await criarCreators(db);
  await db.query(sql(await plano()));
  const p2 = await plano({ semPost: "s1_01", perfil: "# Perfil\nOutro tom." });
  await db.query(sql(p2));
  const c = compararRelatorio(p2.esperado, await lerRelatorio(db, "vanessalopess009"));
  expect(c).toEqual({ ok: true, diferencas: [] });
});
