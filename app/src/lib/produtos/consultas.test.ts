// 11: o Supabase devolve no máximo 1000 linhas por pedido; as consultas do Estúdio e dos Produtos leem em páginas.
import { beforeEach, describe, expect, it, vi } from "vitest";

const MAX_ROWS = 1000;
const tabelas: Record<string, Record<string, unknown>[]> = {};

function consulta(linhas: Record<string, unknown>[]) {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "is", "neq", "in", "order", "contains", "limit"]) q[m] = () => q;
  q.range = (de: number, ate: number) => Promise.resolve({ data: linhas.slice(de, Math.min(ate + 1, de + MAX_ROWS)), error: null });
  // sem range o PostgREST corta em max_rows
  q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => Promise.resolve({ data: linhas.slice(0, MAX_ROWS), error: null }).then(ok, erro);
  return q;
}
const cliente = { from: (t: string) => consulta(tabelas[t] ?? []), rpc: (f: string) => consulta(tabelas[`rpc:${f}`] ?? []) };
vi.mock("@/lib/supabase/server", () => ({ criarClienteServidor: async () => cliente }));

const muitas = (n: number, f: (i: number) => Record<string, unknown>) => Array.from({ length: n }, (_, i) => f(i));

describe("leitura acima de 1000 linhas", () => {
  beforeEach(() => {
    for (const k of Object.keys(tabelas)) delete tabelas[k];
  });
  it("resumosDaCreator lê as 1500 sessões em duas páginas", async () => {
    tabelas["rpc:resumo_sessoes"] = muitas(1500, (i) => ({ id: `s${i}`, produto_id: null, status: "gravando", criada_em: "2026-12-01T00:00:00Z", teste: false, na_lixeira: false, tipo: "normal", andando: false, total: 0, pendentes: 0, aprovados: 0, postados: 0, ganchos: 0, ganchos_feitos: 0 }));
    const { resumosDaCreator } = await import("./consultas");
    expect(await resumosDaCreator("c")).toHaveLength(1500);
  });
  it("consultasHoje lê 1500 sessões e 2500 vídeos", async () => {
    tabelas.sessoes = muitas(1500, (i) => ({ id: `s${i}`, produto_id: null, status: "gravando", created_at: "x", is_teste: false, na_lixeira_em: null, tipo: "normal" }));
    tabelas.videos = muitas(2500, (i) => ({ id: `v${i}`, sessao_id: "s1", status: "aprovado", postado_em: null, capa_r2_key: null, arquivo_apagado_em: null, created_at: "x", na_lixeira_em: null, arquivado: false }));
    const { consultasHoje } = await import("@/lib/estudio/consultas");
    const d = await consultasHoje("c");
    expect(d.sessoes).toHaveLength(1500);
    expect(d.videos).toHaveLength(2500);
  });
  it("consultasProdutos lê 1200 produtos e 1200 roteiros", async () => {
    tabelas.produtos = muitas(1200, (i) => ({ id: `p${i}`, nome: `P${i}`, nicho: "Moda", dados: {}, created_at: "x", is_teste: false }));
    tabelas.roteiros = muitas(1200, (i) => ({ produto_id: `p${i}` }));
    const { consultasProdutos } = await import("./consultas");
    const d = await consultasProdutos("c");
    expect(d.produtos).toHaveLength(1200);
    expect(d.roteiros.size).toBe(1200);
  });
  it("20: vídeo de gravação na lixeira conta como na lixeira (some dos contadores do Estúdio)", async () => {
    tabelas.sessoes = [{ id: "s1", produto_id: "p", status: "validado", created_at: "x", is_teste: false, na_lixeira_em: "2026-12-06T12:00:00Z", tipo: "normal" }, { id: "s2", produto_id: "p", status: "validado", created_at: "x", is_teste: false, na_lixeira_em: null, tipo: "normal" }];
    tabelas.videos = [
      { id: "v1", sessao_id: "s1", status: "pendente", postado_em: null, capa_r2_key: null, arquivo_apagado_em: null, created_at: "x", na_lixeira_em: null, arquivado: false },
      { id: "v2", sessao_id: "s2", status: "pendente", postado_em: null, capa_r2_key: null, arquivo_apagado_em: null, created_at: "x", na_lixeira_em: null, arquivado: false },
    ];
    const { consultasHoje } = await import("@/lib/estudio/consultas");
    const d = await consultasHoje("c");
    expect(d.videos.find((v) => v.id === "v1")?.naLixeira).toBe(true);
    expect(d.videos.find((v) => v.id === "v2")?.naLixeira).toBe(false);
  });
});
