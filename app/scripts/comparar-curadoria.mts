// 18: comparativo antes x depois da curadoria do Staffy, em produtos reais. SÓ LÊ o banco e o R2; não grava nada.
//
// Uso (Victor, no Mac, com as variáveis do ambiente num arquivo que não vai para o git):
//   cd app && npx tsx --conditions=react-server --env-file=<arquivo> scripts/comparar-curadoria.mts \
//     --exemplos scripts/banco-ganchos.json [--seco] <produtoId ou parte do nome> […]
// Variáveis: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, ANTHROPIC_API_KEY, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
// R2_SECRET_ACCESS_KEY, R2_BUCKET (opcional ANTHROPIC_MODEL_ROTEIRO).
// Os produtos rodam em ordem; os ganchos novos de um entram no histórico do seguinte (mostra a variedade).
// Saída: docs/superpowers/notas/2026-12-06-18-comparativo.md
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { gerarCuradoria, LIMITE_REDATOR_MS } from "@/lib/curadoria/gerar";
import { historicoDeRoteiros } from "@/lib/curadoria/historico";
import { edicoesDaDona, historicoDaCreator } from "@/lib/curadoria/servidor";
import { normalizarFrase } from "@/lib/curadoria/texto";
import { parecido } from "@/lib/curadoria/variedade";
import { chamarClaude, type ImagemIa } from "@/lib/ia/claude";
import { lerJson, promptRoteiro } from "@/lib/ia/prompts";
import { letraDoNicho } from "@/lib/preparacao/produtos";
import { juntarRoteiroIa } from "@/lib/preparacao/roteiro";
import type { Curadoria, Exemplo, Formato, RoteiroProduto, Template } from "@/lib/preparacao/tipos";
import { fotosDoProduto } from "@/lib/produtos/lista";
import { r2DoAmbiente } from "@/lib/r2/servidor";
import type { Database } from "@/lib/supabase/database.types";

const args = process.argv.slice(2);
const seco = args.includes("--seco");
const iEx = args.indexOf("--exemplos");
const arquivoExemplos = iEx >= 0 ? args[iEx + 1] : "";
const ids = args.filter((a, i) => !a.startsWith("--") && i !== iEx + 1);
if (!arquivoExemplos || !ids.length) {
  console.error("uso: comparar-curadoria.mts --exemplos <banco.json> [--seco] <produtoId>…");
  process.exit(1);
}
const banco = JSON.parse(readFileSync(arquivoExemplos, "utf8")) as Record<string, Exemplo[]>;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chave = process.env.SUPABASE_SECRET_KEY;
if (!url || !chave) throw new Error("faltam NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY");
const sb = createClient<Database>(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
const modelo = process.env.ANTHROPIC_MODEL_ROTEIRO || "claude-sonnet-5-5";
const log = { info: () => {}, warn: (o: unknown) => console.warn("aviso:", JSON.stringify(o)) };

/** Curadoria como o app lê hoje (só as globais + da creator), com o banco novo somado só no lado "depois". */
async function curadoriaHoje(creatorId: string, nicho: string): Promise<Curadoria> {
  const { data } = await sb
    .from("referencias")
    .select("creator_id, tipo, chave, dados")
    .in("tipo", ["exemplo", "modulo_base", "template", "cta", "formato"])
    .is("deleted_at", null)
    .or(`creator_id.is.null,creator_id.eq.${creatorId}`);
  const linhas = data ?? [];
  const lista = (v: unknown) => (Array.isArray(v) ? v : []);
  const de = (tipo: string) => linhas.filter((r) => r.tipo === tipo);
  const letra = letraDoNicho(nicho);
  const ordem = (a: { chave: string }, b: { chave: string }) => Number(a.chave) - Number(b.chave) || a.chave.localeCompare(b.chave);
  return {
    exemplos: lista(de("exemplo").find((r) => r.chave === nicho)?.dados) as Exemplo[],
    exemplosDeTodos: [],
    modulosBase: lista(de("modulo_base").find((r) => r.chave === nicho)?.dados).map(String),
    templates: de("template").sort(ordem).map((r) => r.dados as unknown as Template).filter((t) => typeof t?.texto === "string" && String(t.nichos ?? "").includes(letra)),
    ctax: de("cta").sort(ordem).map((r) => (r.dados as { valor?: unknown })?.valor).filter((v): v is string => typeof v === "string"),
    formatos: Object.fromEntries(de("formato").map((r) => [r.chave, r.dados as unknown as Formato])),
  };
}

function comBanco(c: Curadoria, nicho: string): Curadoria {
  const vistos = new Set(c.exemplos.map((e) => normalizarFrase(e.g)));
  const novos = (banco[nicho] ?? []).filter((e) => !vistos.has(normalizarFrase(e.g)));
  return { ...c, exemplos: [...c.exemplos, ...novos], exemplosDeTodos: Object.values(banco).flat() };
}

async function fotos(dados: Record<string, unknown> | null): Promise<ImagemIa[]> {
  const r2 = r2DoAmbiente();
  const lidas = await Promise.allSettled(
    fotosDoProduto(dados).map(async (f) => {
      const resp = await fetch(await r2.assinarLeitura(f.chave), { signal: AbortSignal.timeout(8_000) });
      if (!resp.ok) throw new Error("foto");
      return { tipo: "image/jpeg" as const, base64: Buffer.from(await resp.arrayBuffer()).toString("base64") };
    }),
  );
  return lidas.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}

const celula = (t?: string) => (t ?? "").replace(/\|/g, "/").replace(/\n/g, " ");
function tabela(r: RoteiroProduto): string {
  const linhas = r.ganchos.map((g, i) => `| ${i + 1} | ${celula(g.tipo)} | ${celula(g.texto)} | ${celula(g.headline)} | ${celula(g.acao)} |`);
  return ["| # | Tipo | Fala | Headline | Ação |", "|---|---|---|---|---|", ...linhas].join("\n");
}
function medidas(r: RoteiroProduto, historico: string[]): string {
  const g = r.ganchos.map((x) => x.texto);
  let pares = 0;
  for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) if (parecido(g[a], g[b])) pares++;
  const repetidos = g.filter((t) => historico.some((h) => parecido(t, h))).length;
  const tipos = new Set(r.ganchos.map((x) => x.tipo)).size;
  return `Tipos distintos: **${tipos}** · pares parecidos entre si: **${pares}** · parecidos com o que ela já tinha: **${repetidos}**`;
}

const saida: string[] = ["# Comparativo da curadoria — antes x depois (plano 18)", "", `Modelo: ${modelo} · gerado em ${new Date().toLocaleString("pt-BR")}`, ""];
let acumulado: string[] = [];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
for (const id of ids) {
  // aceita o ID ou um pedaço do nome ("Regata Poliamida")
  const consulta = sb.from("produtos").select("id, creator_id, nome, nicho, dados").is("deleted_at", null);
  const { data: achados } = UUID.test(id) ? await consulta.eq("id", id).limit(1) : await consulta.ilike("nome", `%${id}%`).order("created_at").limit(1);
  const p = achados?.[0];
  if (!p) {
    console.error(`produto "${id}" não encontrado`);
    continue;
  }
  const nicho = p.nicho ?? "Moda";
  const dados = (p.dados as Record<string, unknown>) ?? null;
  const descricao = typeof dados?.descricao === "string" ? dados.descricao : undefined;
  const [hoje, imagens, historicoBanco, edicoes] = await Promise.all([
    curadoriaHoje(p.creator_id, nicho),
    seco ? Promise.resolve([]) : fotos(dados),
    historicoDaCreator(sb, p.creator_id, p.id),
    edicoesDaDona(sb, p.creator_id),
  ]);
  const depois = comBanco(hoje, nicho);
  const historico = [...acumulado, ...historicoBanco].slice(0, 60);
  console.log(`${p.nome} (${nicho}): exemplos hoje ${hoje.exemplos.length}, depois ${depois.exemplos.length}; fotos ${imagens.length}; histórico ${historico.length}`);
  if (seco) continue;

  const t0 = Date.now();
  const bruto = await chamarClaude(modelo, promptRoteiro({ nome: p.nome, nicho, refs: [], exemplos: hoje.exemplos, descricao, fotos: imagens.length }), 75_000, 8000, imagens);
  const antes = juntarRoteiroIa(lerJson(bruto), { nome: p.nome, nicho }, hoje);
  const t1 = Date.now();
  const novo = await gerarCuradoria(
    { produto: { id: p.id, nome: p.nome, nicho }, descricao, imagens, curadoria: depois, historico, edicoes, comCritico: true, ganchos: 28, limiteRedatorMs: LIMITE_REDATOR_MS },
    { chamar: chamarClaude, modelo, log },
  );
  const t2 = Date.now();
  acumulado = [...historicoDeRoteiros([novo.conteudo]), ...acumulado];

  saida.push(
    `## ${p.nome}`,
    "",
    `Nicho ${nicho} · ${imagens.length} foto(s) · descrição: ${descricao ? "sim" : "não"} · histórico usado: ${historico.length} frases`,
    "",
    `### Hoje (uma chamada, ${Math.round((t1 - t0) / 1000)} s)`,
    "",
    medidas(antes, historico),
    "",
    tabela(antes),
    "",
    `CTAs: ${antes.ctas.join(" · ")}`,
    "",
    `### Novo (redator + crítico ${novo.critico}, ${Math.round((t2 - t1) / 1000)} s)`,
    "",
    medidas(novo.conteudo, historico),
    "",
    tabela(novo.conteudo),
    "",
    `CTAs: ${novo.conteudo.ctas.join(" · ")}`,
    "",
  );
  console.log(`  ok: hoje ${Math.round((t1 - t0) / 1000)} s, novo ${Math.round((t2 - t1) / 1000)} s (crítico ${novo.critico})`);
}
if (!seco) {
  const destino = new URL("../../docs/superpowers/notas/2026-12-06-18-comparativo.md", import.meta.url);
  writeFileSync(destino, saida.join("\n"));
  console.log(`escrito: ${destino.pathname}`);
}
