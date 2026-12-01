import type { Linha, Plano, Tabela } from "./transformar.ts";

/** Literal SQL seguro (standard_conforming_strings): aspas duplicadas; objetos viram texto JSON. */
export function lit(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error(`número inválido: ${v}`);
    return String(v);
  }
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  const texto = typeof v === "string" ? v : JSON.stringify(v);
  if (texto.includes("\u0000")) throw new Error("texto com caractere nulo (\\u0000) não cabe no Postgres");
  return `'${texto.replace(/'/g, "''")}'`;
}

type Coluna = [nome: string, tipo: string];
interface Spec {
  colunas: Coluna[]; // colunas próprias (vêm da linha com o mesmo nome)
  refs?: { coluna: string; campo: string; tabela: Tabela }[]; // *_legado_id → id
  soInsere?: Coluna[]; // gravadas só na criação (created_at)
}

const SPECS: Partial<Record<Tabela, Spec>> = {
  produtos: { colunas: [["slug", "text"], ["nome", "text"], ["nicho", "text"], ["dados", "jsonb"], ["curadoria_profunda", "boolean"]] },
  roteiros: { colunas: [["origem", "text"], ["conteudo", "jsonb"]], refs: [{ coluna: "produto_id", campo: "produto_legado_id", tabela: "produtos" }] },
  amostras: { colunas: [["status", "text"], ["dados", "jsonb"]], refs: [{ coluna: "produto_id", campo: "produto_legado_id", tabela: "produtos" }] },
  agenda: { colunas: [["dia", "date"], ["itens", "jsonb"]] },
  sessoes: {
    colunas: [["tipo", "text"], ["status", "text"], ["config", "jsonb"], ["roteiro", "jsonb"], ["tempos", "jsonb"]],
    refs: [{ coluna: "produto_id", campo: "produto_legado_id", tabela: "produtos" }],
    soInsere: [["created_at", "timestamptz"]],
  },
  videos: {
    colunas: [["n", "int"], ["nome", "text"], ["fala", "text"], ["duracao_s", "numeric"], ["textos", "jsonb"], ["status", "text"],
      ["tempo_revisao_ms", "int"], ["arquivado", "boolean"], ["legado", "jsonb"]],
    refs: [{ coluna: "sessao_id", campo: "sessao_legado_id", tabela: "sessoes" }],
    soInsere: [["created_at", "timestamptz"]],
  },
  desempenho_videos: {
    colunas: [["tiktok_video_id", "text"], ["publicado_em", "timestamptz"], ["duracao_s", "numeric"], ["legenda", "text"], ["hashtags", "text"],
      ["views", "int"], ["curtidas", "int"], ["comentarios", "int"], ["compart", "int"], ["salvos", "int"], ["transcricao", "text"],
      ["gancho", "text"], ["cta", "text"], ["tipo_gancho", "text"], ["formato", "text"], ["falado", "boolean"], ["dados", "jsonb"]],
    refs: [{ coluna: "produto_id", campo: "produto_legado_id", tabela: "produtos" }],
  },
  gmv: {
    colunas: [["tiktok_video_id", "text"], ["titulo", "text"], ["periodo_ini", "date"], ["periodo_fim", "date"], ["valor", "numeric"],
      ["itens", "int"], ["views_app", "int"], ["fonte", "text"]],
  },
  comentarios: {
    colunas: [["tiktok_video_id", "text"], ["autor_hash", "text"], ["texto", "text"], ["curtidas", "int"], ["publicado_em", "timestamptz"],
      ["n_respostas", "int"], ["ela_respondeu", "boolean"], ["tema", "text"], ["pergunta", "boolean"], ["usado_em", "text"], ["dados", "jsonb"]],
  },
  respostas_roteiro: {
    colunas: [["comentario_legado_id", "text"], ["tipo", "text"], ["fala", "text"], ["status", "text"], ["dados", "jsonb"]],
    refs: [{ coluna: "produto_id", campo: "produto_legado_id", tabela: "produtos" }],
  },
  documentos_legado: { colunas: [["caminho", "text"], ["tipo", "text"], ["conteudo", "text"], ["sha256", "text"]] },
};
// Ordem de dependência (pais antes dos filhos).
const ORDEM: Tabela[] = ["produtos", "roteiros", "amostras", "agenda", "sessoes", "videos", "desempenho_videos", "gmv", "comentarios", "respostas_roteiro", "documentos_legado"];

const valor = (v: unknown, tipo: string) => `${lit(v)}::${tipo}`;

function upsert(tabela: Tabela, linhas: Linha[]): string {
  if (!linhas.length) return "";
  const spec = SPECS[tabela]!;
  const refs = spec.refs ?? [];
  const soInsere = spec.soInsere ?? [];
  const campos: Coluna[] = [["legado_id", "text"], ...spec.colunas, ...refs.map((r) => [r.campo, "text"] as Coluna), ...soInsere];
  const valores = linhas.map((l) => `(${campos.map(([c, t]) => valor(l[c], t)).join(", ")})`).join(",\n  ");
  const destino = [...spec.colunas.map(([c]) => c), ...refs.map((r) => r.coluna)];
  const origem = [
    ...spec.colunas.map(([c]) => `v.${c}`),
    ...refs.map((r) => `(SELECT x.id FROM public.${r.tabela} x WHERE x.creator_id = a.creator_id AND x.legado_id = v.${r.campo})`),
  ];
  const atualiza = [...destino, "deleted_at"];
  return `
INSERT INTO public.${tabela} AS t (creator_id, legado_id, ${[...destino, ...soInsere.map(([c]) => c)].join(", ")})
SELECT a.creator_id, v.legado_id, ${[...origem, ...soInsere.map(([c]) => `coalesce(v.${c}, now())`)].join(", ")}
FROM _alvo a, (VALUES
  ${valores}
) AS v(${campos.map(([c]) => c).join(", ")})
ON CONFLICT (creator_id, legado_id) DO UPDATE SET ${destino.map((c) => `${c} = EXCLUDED.${c}`).join(", ")}, deleted_at = NULL
WHERE (${atualiza.map((c) => `t.${c}`).join(", ")}) IS DISTINCT FROM (${destino.map((c) => `EXCLUDED.${c}`).join(", ")}, NULL);
`;
}

function excluirAusentes(tabela: Tabela, linhas: Linha[]): string {
  const ids = linhas.map((l) => lit(l.legado_id)).join(", ");
  return `
UPDATE public.${tabela} t SET deleted_at = now() FROM _alvo a
WHERE t.creator_id = a.creator_id AND t.legado_id IS NOT NULL AND t.deleted_at IS NULL
  AND NOT (t.legado_id = ANY (ARRAY[${ids}]::text[]));`;
}

/** Plano → um SQL em transação única: falha se a creator não existir, atualiza só o que mudou, exclui (lógico) o que sumiu. */
export function gerarSql(p: Plano, opcoes: { handle: string; rodada: string }): string {
  const partes: string[] = [];
  partes.push(`-- Creator Staffy: importação do protótipo (rodada ${opcoes.rodada}). Gerado por migracao/src/sql.ts. Não editar.
BEGIN;
SET LOCAL statement_timeout = '15min';
CREATE TEMP TABLE _alvo ON COMMIT DROP AS SELECT id AS creator_id FROM public.creators WHERE handle = ${lit(opcoes.handle)};
DO $migracao$ BEGIN
  IF (SELECT count(*) FROM _alvo) <> 1 THEN RAISE EXCEPTION 'creator % não encontrada', ${lit(opcoes.handle)}; END IF;
END $migracao$;`);

  for (const t of ORDEM) {
    partes.push(upsert(t, p.linhas[t]));
    partes.push(excluirAusentes(t, p.linhas[t]));
  }

  // Edições (histórico imutável): só entram, com a data original e a dona como autora.
  if (p.linhas.eventos.length) {
    const ev: Coluna[] = [["legado_id", "text"], ["tipo", "text"], ["alvo_tipo", "text"], ["alvo_id", "text"], ["antes", "jsonb"], ["depois", "jsonb"], ["motivo", "text"], ["criado_em", "timestamptz"]];
    const linhas = p.linhas.eventos.map((l) => `(${ev.map(([c, t]) => valor(t === "jsonb" && l[c] !== null && l[c] !== undefined ? JSON.stringify(l[c]) : l[c], t)).join(", ")})`).join(",\n  ");
    partes.push(`
INSERT INTO public.eventos (creator_id, user_id, legado_id, tipo, alvo_tipo, alvo_id, antes, depois, motivo, criado_em)
SELECT a.creator_id, (SELECT m.user_id FROM public.membros m WHERE m.creator_id = a.creator_id AND m.papel = 'dona' LIMIT 1),
       v.legado_id, v.tipo, v.alvo_tipo, v.alvo_id, v.antes, v.depois, v.motivo, v.criado_em
FROM _alvo a, (VALUES
  ${linhas}
) AS v(${ev.map(([c]) => c).join(", ")})
ON CONFLICT (creator_id, legado_id) DO NOTHING;`);
  }

  // Curadoria global (creator_id nulo), pela chave única (tipo, chave).
  if (p.linhas.referencias.length) {
    const valores = p.linhas.referencias.map((l) => `(${valor(l.tipo, "text")}, ${valor(l.chave, "text")}, ${valor(l.dados, "jsonb")})`).join(",\n  ");
    const chaves = p.linhas.referencias.map((l) => lit(`${l.tipo}:${l.chave}`)).join(", ");
    partes.push(`
INSERT INTO public.referencias AS t (tipo, chave, dados)
SELECT v.tipo, v.chave, v.dados FROM (VALUES
  ${valores}
) AS v(tipo, chave, dados)
ON CONFLICT ((coalesce(creator_id, '00000000-0000-0000-0000-000000000000'::uuid)), tipo, chave)
DO UPDATE SET dados = EXCLUDED.dados, deleted_at = NULL
WHERE (t.dados, t.deleted_at) IS DISTINCT FROM (EXCLUDED.dados, NULL);
UPDATE public.referencias t SET deleted_at = now()
WHERE t.creator_id IS NULL AND t.deleted_at IS NULL AND NOT ((t.tipo || ':' || t.chave) = ANY (ARRAY[${chaves}]::text[]));`);
  }

  // Perfil e caderno: nova versão só se o conteúdo mudou.
  for (const d of p.linhas.dna_docs) {
    partes.push(`
INSERT INTO public.dna_docs (creator_id, tipo, versao, conteudo)
SELECT a.creator_id, ${lit(d.tipo)}, coalesce((SELECT max(x.versao) FROM public.dna_docs x WHERE x.creator_id = a.creator_id AND x.tipo = ${lit(d.tipo)}), 0) + 1, ${lit(d.conteudo)}
FROM _alvo a
WHERE ${lit(d.conteudo)} IS DISTINCT FROM (SELECT x.conteudo FROM public.dna_docs x WHERE x.creator_id = a.creator_id AND x.tipo = ${lit(d.tipo)} ORDER BY x.versao DESC LIMIT 1);`);
  }

  partes.push("\nCOMMIT;\n");
  return partes.filter(Boolean).join("\n");
}
