import { createHash } from "node:crypto";
import type { Fontes, Registro } from "./fontes.ts";

export const TABELAS = [
  "produtos", "roteiros", "amostras", "agenda", "sessoes", "videos", "eventos", "referencias", "dna_docs",
  "desempenho_videos", "gmv", "comentarios", "respostas_roteiro", "documentos_legado",
] as const;
export type Tabela = (typeof TABELAS)[number];
export interface Linha {
  legado_id: string;
  [coluna: string]: unknown;
}
export interface Plano {
  linhas: Record<Tabela, Linha[]>;
  esperado: Record<Tabela, number>;
}

export class ErroDeImportacao extends Error {
  constructor(public problemas: string[]) {
    super(`a importação parou: ${problemas.length} problema(s)\n- ${problemas.join("\n- ")}`);
  }
}

const STATUS_VIDEO = new Set(["pendente", "aprovado", "reprovado"]);
const STATUS_AMOSTRA = new Set(["tenho", "pedi", "quero"]);
const TIPO_REFERENCIA: Record<string, string> = {
  videos: "video", catalogo: "catalogo", creators: "creator", insights: "insight", templates: "template",
  ctax: "cta", modulos_base: "modulo_base", curtos_base: "curto_base", formatos: "formato", exemplos: "exemplo",
};
const CHAVES_ROTEIRO = ["ganchos", "ctas", "modulos", "mod_sel", "feitos"];
const CAMPOS_EDICAO = new Set(["acao", "kind", "campo", "slot", "antes", "depois", "ts", "motivo"]);

const s = (v: unknown) => (v === undefined || v === null || v === "" ? null : String(v));
const n = (v: unknown) => (v === undefined || v === null || v === "" ? null : Number(v));
const b = (v: unknown) => (v === undefined || v === null ? null : Boolean(Number(v)));
/** "AAAA-MM-DD" válido ou nulo (o SQLite usa "?" para período desconhecido). */
const dia = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const iso = (ms: unknown) => (typeof ms === "number" ? new Date(ms).toISOString() : null);
const sem = (o: Registro, chaves: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !chaves.includes(k)));

/** Data do SQLite sem fuso → horário de São Paulo (-03:00; sem horário de verão desde 2019). */
export function dataSaoPaulo(v: unknown): string | null {
  const t = s(v);
  if (!t) return null;
  const m = t.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?$/);
  if (!m) return t; // já tem fuso ou outro formato: o Postgres interpreta
  const hora = m[2] ? (m[2].length === 5 ? `${m[2]}:00` : m[2]) : "00:00:00";
  return `${m[1]}T${hora}-03:00`;
}

/** Fontes → linhas por tabela. Para com a lista de problemas em vez de adivinhar. */
export function transformar(f: Fontes): Plano {
  const problemas: string[] = [];
  const L = Object.fromEntries(TABELAS.map((t) => [t, [] as Linha[]])) as Record<Tabela, Linha[]>;

  // ---------- produtos e roteiros (nuvem > curadoria > SQLite > menções em amostras e sessões)
  const produtos = new Map<string, Linha>();
  const fontesDe = new Map<string, Record<string, unknown>>();
  const guardar = (id: string, origem: string, linha: Omit<Linha, "legado_id">, bruto: unknown) => {
    const fontes = fontesDe.get(id) ?? {};
    fontes[origem] = bruto;
    fontesDe.set(id, fontes);
    if (!produtos.has(id)) produtos.set(id, { legado_id: id, slug: id, ...linha });
  };
  const roteiros = new Map<string, Linha>();
  for (const r of f.nuvem.roteiros) {
    const id = String(r.id);
    guardar(id, "nuvem", { nome: s(r.nome) ?? id, nicho: s(r.nicho), curadoria_profunda: false }, r);
    roteiros.set(id, { legado_id: id, produto_legado_id: id, origem: `nuvem:${s(r.origem) ?? "app"}`, conteudo: sem(r, ["id"]) });
  }
  for (const p of (f.curadoria.produtos as Registro[] | undefined) ?? []) {
    const id = String(p.id);
    guardar(id, "curadoria", { nome: s(p.nome) ?? id, nicho: s(p.nicho), curadoria_profunda: Boolean(p.curadoria) }, p);
    if (!roteiros.has(id)) roteiros.set(id, { legado_id: id, produto_legado_id: id, origem: "curadoria", conteudo: sem(p, ["id"]) });
  }
  for (const p of f.sqlite.produtos) {
    const id = String(p.pid);
    guardar(id, "sqlite", { nome: s(p.nome) ?? id, nicho: s(p.nicho), curadoria_profunda: false }, p);
  }
  for (const a of f.nuvem.amostras) guardar(String(a.id), "amostra", { nome: s(a.titulo) ?? String(a.id), nicho: null, curadoria_profunda: false }, { titulo: a.titulo });
  for (const se of f.nuvem.sessoes) {
    const pid = s(se.produto_id);
    if (pid && pid !== "avulso") guardar(pid, "sessao", { nome: s(se.produto_nome) ?? pid, nicho: null, curadoria_profunda: false }, { nome: se.produto_nome });
  }
  for (const [id, linha] of produtos) {
    const fontes = fontesDe.get(id) ?? {};
    const vencedora = Object.keys(fontes)[0];
    linha.dados = {
      origem: vencedora,
      origem_bruta: fontes[vencedora],
      fontes: Object.fromEntries(Object.entries(fontes).filter(([k]) => k !== vencedora)),
    };
    L.produtos.push(linha);
  }
  L.roteiros.push(...roteiros.values());

  // ---------- amostras e agenda
  for (const a of f.nuvem.amostras) {
    if (!STATUS_AMOSTRA.has(String(a.status))) problemas.push(`amostra ${a.id}: status "${a.status}" fora das regras (tenho, pedi, quero)`);
    L.amostras.push({ legado_id: String(a.id), produto_legado_id: String(a.id), status: a.status, dados: sem(a, ["id", "status"]) });
  }
  for (const a of f.nuvem.agenda) {
    const extras = Object.keys(a).filter((k) => !["id", "dia", "itens", "atualizado_em"].includes(k));
    if (extras.length) problemas.push(`agenda ${a.id}: campos não mapeados (${extras.join(", ")})`);
    L.agenda.push({ legado_id: String(a.id), dia: s(a.dia), itens: a.itens ?? [] });
  }

  // ---------- sessões, produção, vídeos e edições
  const sessoes = new Set(f.nuvem.sessoes.map((x) => String(x.id)));
  const producao = new Map<string, Registro>();
  for (const pr of f.nuvem.producao) {
    const sid = String(pr.sessao ?? pr.id);
    if (!sessoes.has(sid)) problemas.push(`producao ${pr.id}: sessão "${sid}" não existe`);
    producao.set(sid, pr);
  }
  const chavesEvento = new Set<string>();
  const eventos = (alvo: "sessao" | "post", id: string, edicoes: unknown) => {
    (Array.isArray(edicoes) ? (edicoes as Registro[]) : []).forEach((e, i) => {
      // Chave estável (data + resumo do conteúdo), não a posição: o protótipo pode aparar a lista entre backups.
      if (typeof e.ts !== "number") {
        problemas.push(`${alvo} ${id}, edição ${i}: edição sem data (ts)`);
        return;
      }
      const resumo = createHash("sha256").update(JSON.stringify(sem(e, ["ts"]), Object.keys(e).sort())).digest("hex").slice(0, 12);
      const legadoId = `${alvo}:${id}:edicao:${e.ts}:${resumo}`;
      if (chavesEvento.has(legadoId)) return; // a mesma edição repetida na lista entra uma vez
      chavesEvento.add(legadoId);
      // Campos além dos conhecidos: antes_X/depois_X vão junto do antes/depois; o resto vai no depois. Nada se perde.
      const extras = Object.keys(e).filter((k) => !CAMPOS_EDICAO.has(k));
      let antes: unknown = e.antes ?? null;
      let depois: unknown = e.depois ?? null;
      if (extras.length) {
        const a: Registro = { valor: antes };
        const d: Registro = { valor: depois };
        for (const k of extras) {
          if (k.startsWith("antes_")) a[k.slice(6)] = e[k];
          else if (k.startsWith("depois_")) d[k.slice(7)] = e[k];
          else d[k] = e[k];
        }
        antes = a;
        depois = d;
      }
      const qual = s(e.kind) ?? s(e.campo) ?? "texto";
      L.eventos.push({
        legado_id: legadoId,
        tipo: s(e.acao) ?? "editar",
        alvo_tipo: `${alvo}.${qual}`,
        alvo_id: alvo === "sessao" && e.slot !== undefined ? `${id}#${e.slot}` : id,
        antes,
        depois,
        motivo: s(e.motivo),
        criado_em: iso(e.ts),
      });
    });
  };
  for (const se of f.nuvem.sessoes) {
    const id = String(se.id);
    const pid = s(se.produto_id);
    const tempos = Object.fromEntries(Object.entries(se).filter(([k]) => /_(ini|fim)$/.test(k)));
    const roteiro = Object.fromEntries(Object.entries(se).filter(([k]) => CHAVES_ROTEIRO.includes(k)));
    const config: Registro = sem(se, ["id", "status", "edicoes", "produto_id", "criado_em", ...CHAVES_ROTEIRO, ...Object.keys(tempos)]);
    if (producao.has(id)) config.producao = sem(producao.get(id)!, ["id", "sessao"]);
    if (!s(se.status)) problemas.push(`sessao ${id}: sem status`);
    L.sessoes.push({
      legado_id: id,
      produto_legado_id: pid && pid !== "avulso" ? pid : null,
      tipo: pid === "avulso" ? "avulso" : "normal",
      status: se.status,
      config,
      roteiro,
      tempos,
      created_at: iso(se.criado_em),
    });
    eventos("sessao", id, se.edicoes);
  }
  for (const p of f.nuvem.posts) {
    const id = String(p.id);
    const sid = String(p.sessao);
    if (!sessoes.has(sid)) problemas.push(`post ${id}: sessão "${sid}" não existe`);
    if (!STATUS_VIDEO.has(String(p.status))) problemas.push(`post ${id}: status "${p.status}" fora das regras (pendente, aprovado, reprovado)`);
    L.videos.push({
      legado_id: id,
      sessao_legado_id: sid,
      n: n(p.n),
      nome: s(p.nome),
      fala: s(p.fala),
      duracao_s: n(p.duracao_s),
      textos: { headline: p.headline ?? null, legenda: p.legenda ?? null, hashtags: p.hashtags ?? null },
      status: p.status,
      tempo_revisao_ms: n(p.tempo_ms) ?? 0,
      arquivado: producao.get(sid)?.arquivado === true,
      legado: sem(p, ["id", "sessao", "n", "nome", "fala", "duracao_s", "headline", "legenda", "hashtags", "status", "tempo_ms", "edicoes"]),
      created_at: iso(p.criado_em),
    });
    eventos("post", id, p.edicoes);
  }

  // ---------- curadoria global → referencias
  for (const [chave, valor] of Object.entries(f.curadoria)) {
    if (chave === "produtos") continue;
    const tipo = TIPO_REFERENCIA[chave];
    if (!tipo) {
      problemas.push(`curadoria: "${chave}" sem tipo de referência`);
      continue;
    }
    const itens: [string, unknown][] = Array.isArray(valor)
      ? valor.map((v, i) => {
          // Identidade: id no catálogo, @ (h) nos creators; nas outras listas, a posição (o h dos vídeos é o gancho).
          const r = (v ?? {}) as Registro;
          const id = chave === "catalogo" ? s(r.id) : chave === "creators" ? s(r.h) : null;
          return [id ?? String(i), v];
        })
      : Object.entries(valor as Registro);
    for (const [k, v] of itens) L.referencias.push({ legado_id: `${tipo}:${k}`, tipo, chave: k, dados: typeof v === "object" && v !== null ? v : { valor: v } });
  }

  // ---------- perfil, caderno e documentos
  for (const d of f.documentos) {
    if (d.caminho === "perfil.md") L.dna_docs.push({ legado_id: "perfil", tipo: "perfil", conteudo: d.conteudo });
    else if (d.caminho === "caderno-de-aprendizados.md") L.dna_docs.push({ legado_id: "caderno", tipo: "caderno", conteudo: d.conteudo });
    else if (/\.md$/.test(d.caminho)) L.documentos_legado.push({ legado_id: d.caminho, caminho: d.caminho, tipo: "analise", conteudo: d.conteudo, sha256: d.sha256 });
    else if (/\.json$/.test(d.caminho)) L.documentos_legado.push({ legado_id: d.caminho, caminho: d.caminho, tipo: "json", conteudo: d.conteudo, sha256: d.sha256 });
    else if (/\.tsv$/.test(d.caminho)) L.documentos_legado.push({ legado_id: d.caminho, caminho: d.caminho, tipo: "tsv", conteudo: d.conteudo, sha256: d.sha256 });
    else problemas.push(`documento ${d.caminho}: tipo de arquivo sem destino`);
  }
  if (f.sqlite.agenda.length) {
    const conteudo = JSON.stringify(f.sqlite.agenda);
    L.documentos_legado.push({
      legado_id: "sqlite/agenda.json", caminho: "sqlite/agenda.json", tipo: "agenda_antiga", conteudo,
      sha256: createHash("sha256").update(conteudo).digest("hex"),
    });
  }

  // ---------- desempenho (SQLite): coluna que o mapeamento não conhece para a importação
  const COLUNAS_SQLITE: Record<string, string[]> = {
    produtos: ["pid", "nome", "apelido", "nicho", "status", "preco", "obs"],
    videos: ["id", "pid", "criado_em", "duracao_s", "legenda", "hashtags", "views", "curtidas", "comentarios", "compart", "salvos", "transcricao", "gancho", "cta", "tipo_gancho", "formato", "falado", "coletado_em", "fonte"],
    gmv: ["video_id", "titulo", "periodo_ini", "periodo_fim", "gmv", "itens", "views_app", "fonte"],
    comentarios: ["cid", "video_id", "autor_hash", "texto", "curtidas", "criado_em", "n_respostas", "ela_respondeu", "tema", "pergunta", "usado_em", "coletado_em"],
    respostas_roteiro: ["id", "cid", "pid", "tipo", "fala", "criado_em", "status"],
    agenda: ["dia", "ordem", "pid", "produto", "video_ref", "categoria", "obs"],
  };
  for (const [tabela, colunas] of Object.entries(COLUNAS_SQLITE)) {
    const extras = new Set((f.sqlite[tabela as keyof typeof f.sqlite] ?? []).flatMap((r) => Object.keys(r).filter((k) => !colunas.includes(k))));
    if (extras.size) problemas.push(`SQLite ${tabela}: colunas não mapeadas (${[...extras].join(", ")})`);
  }
  for (const v of f.sqlite.videos) {
    const pid = s(v.pid);
    L.desempenho_videos.push({
      legado_id: String(v.id), tiktok_video_id: String(v.id), produto_legado_id: pid && produtos.has(pid) ? pid : null,
      publicado_em: dataSaoPaulo(v.criado_em), duracao_s: n(v.duracao_s), legenda: s(v.legenda), hashtags: s(v.hashtags),
      views: n(v.views), curtidas: n(v.curtidas), comentarios: n(v.comentarios), compart: n(v.compart), salvos: n(v.salvos),
      transcricao: s(v.transcricao), gancho: s(v.gancho), cta: s(v.cta), tipo_gancho: s(v.tipo_gancho), formato: s(v.formato),
      falado: b(v.falado), dados: { coletado_em: s(v.coletado_em), fonte: s(v.fonte), pid },
    });
  }
  for (const g of f.sqlite.gmv) {
    L.gmv.push({
      legado_id: [g.video_id, g.titulo, g.periodo_ini, g.periodo_fim].map((x) => s(x) ?? "").join("|"),
      tiktok_video_id: s(g.video_id), titulo: s(g.titulo), periodo_ini: dia(g.periodo_ini), periodo_fim: dia(g.periodo_fim),
      valor: n(g.gmv), itens: n(g.itens), views_app: n(g.views_app), fonte: s(g.fonte),
    });
  }
  for (const c of f.sqlite.comentarios) {
    L.comentarios.push({
      legado_id: String(c.cid), tiktok_video_id: s(c.video_id), autor_hash: s(c.autor_hash), texto: s(c.texto),
      curtidas: n(c.curtidas), publicado_em: dataSaoPaulo(c.criado_em), n_respostas: n(c.n_respostas),
      ela_respondeu: b(c.ela_respondeu), tema: s(c.tema), pergunta: b(c.pergunta), usado_em: s(c.usado_em),
      dados: { coletado_em: s(c.coletado_em) },
    });
  }
  for (const r of f.sqlite.respostas_roteiro) {
    const pid = s(r.pid);
    L.respostas_roteiro.push({
      legado_id: String(r.id), comentario_legado_id: s(r.cid), produto_legado_id: pid && produtos.has(pid) ? pid : null,
      tipo: s(r.tipo), fala: s(r.fala), status: s(r.status), dados: { criado_em: s(r.criado_em), pid },
    });
  }

  if (problemas.length) throw new ErroDeImportacao(problemas);
  const esperado = Object.fromEntries(TABELAS.map((t) => [t, L[t].length])) as Record<Tabela, number>;
  return { linhas: L, esperado };
}
