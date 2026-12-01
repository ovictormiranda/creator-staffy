import { backupFixture, nuvemFixture } from "../test/fixtures.ts";
import { lerFontes, type Fontes } from "./fontes.ts";
import { ErroDeImportacao, transformar } from "./transformar.ts";

async function fontes(): Promise<Fontes> {
  return lerFontes((await backupFixture()).pasta);
}

it("contagens esperadas batem com as linhas e com a fixture", async () => {
  const p = transformar(await fontes());
  for (const [tabela, linhas] of Object.entries(p.linhas)) expect(p.esperado[tabela as keyof typeof p.esperado]).toBe(linhas.length);
  expect(p.esperado.sessoes).toBe(2);
  expect(p.esperado.videos).toBe(3);
  expect(p.esperado.eventos).toBe(4);
  expect(p.esperado.amostras).toBe(2);
  expect(p.esperado.agenda).toBe(1);
  expect(p.esperado.dna_docs).toBe(2);
  expect(p.esperado.desempenho_videos).toBe(2);
  expect(p.esperado.gmv).toBe(1);
  expect(p.esperado.comentarios).toBe(2);
  expect(p.esperado.respostas_roteiro).toBe(1);
  // blusa-feminina, vestido, 999 (curadoria e nuvem) + 111, 222 (SQLite)
  expect(p.linhas.produtos.map((l) => l.legado_id).sort()).toEqual(["111", "222", "999", "blusa-feminina", "vestido"]);
  // 2 vídeos + 1 catálogo + 1 creator + 2 insights + 1 template + 2 CTAs + 1 módulo + 1 curto + 1 formato + 1 exemplo
  expect(p.esperado.referencias).toBe(13);
});

it("post de sessão inexistente e status desconhecido: lista os dois problemas", async () => {
  const f = await fontes();
  f.nuvem.posts.push({ id: "x_01", sessao: "nao-existe", status: "aprovado", edicoes: [] });
  f.nuvem.posts[0] = { ...f.nuvem.posts[0], status: "xyz" };
  try {
    transformar(f);
    throw new Error("deveria falhar");
  } catch (e) {
    expect(e).toBeInstanceOf(ErroDeImportacao);
    const problemas = (e as ErroDeImportacao).problemas.join("\n");
    expect(problemas).toMatch(/x_01.*nao-existe/);
    expect(problemas).toMatch(/s1_01.*xyz/);
  }
});

it("produto na nuvem e na curadoria: um só, conteúdo da nuvem, curadoria guardada em dados.fontes", async () => {
  const p = transformar(await fontes());
  const produto = p.linhas.produtos.filter((l) => l.legado_id === "999");
  expect(produto).toHaveLength(1);
  expect(produto[0].nome).toBe("Produto dela");
  expect((produto[0].dados as { fontes: Record<string, unknown> }).fontes.curadoria).toMatchObject({ nome: "Produto dela (curado)" });
  const roteiro = p.linhas.roteiros.find((l) => l.legado_id === "999")!;
  expect((roteiro.conteudo as { ganchos: { hist: { texto: string }[] }[] }).ganchos[0].hist[0].texto).toBe("G dela");
  expect(p.linhas.produtos.find((l) => l.legado_id === "blusa-feminina")?.curadoria_profunda).toBe(true);
});

it("edições viram eventos com a data original e o alvo", async () => {
  const p = transformar(await fontes());
  const e = p.linhas.eventos.find((l) => l.alvo_id === "s1#0" && l.depois === "C 😍\nlinha")!;
  expect(e.legado_id).toMatch(/^sessao:s1:edicao:1795485682737:[0-9a-f]{12}$/);
  expect(e.criado_em).toBe(new Date(1795485682737).toISOString());
  expect(e).toMatchObject({ tipo: "ia", alvo_tipo: "sessao.ganchos", alvo_id: "s1#0", antes: "B", depois: "C 😍\nlinha" });
  const ep = p.linhas.eventos.find((l) => l.alvo_id === "s1_01" && l.depois === "H1")!;
  expect(ep).toMatchObject({ tipo: "editar", alvo_tipo: "post.headline", alvo_id: "s1_01", antes: "H0", depois: "H1" });
});

it("vídeos levam textos com versões, status, tempo de revisão, arquivado e o legado do arquivo", async () => {
  const p = transformar(await fontes());
  const v = p.linhas.videos.find((l) => l.legado_id === "s1_01")!;
  expect(v).toMatchObject({ sessao_legado_id: "s1", n: 1, status: "aprovado", tempo_revisao_ms: 286670, arquivado: true });
  expect(v.textos).toEqual({ headline: { hist: ["H1"], i: 0, alts: ["H1 alt"] }, legenda: { hist: ["L1"], i: 0, alts: ["L1 alt"] }, hashtags: { hist: ["#a"], i: 0, alts: ["#a alt"] } });
  expect(v.legado).toMatchObject({ arquivo: "blusa-01", video: { id: "v1", url: "/_blob/aaa" } });
});

it("sessão guarda roteiro, tempos e o resto da configuração, com a produção dentro", async () => {
  const p = transformar(await fontes());
  const s = p.linhas.sessoes.find((l) => l.legado_id === "s1")!;
  expect(s).toMatchObject({ produto_legado_id: "blusa-feminina", status: "validado", tipo: "normal" });
  expect(s.tempos).toEqual({ prep_ini: 1795485472800, prep_fim: 1795485882719 });
  expect(Object.keys(s.roteiro as object).sort()).toEqual(["ctas", "feitos", "ganchos", "mod_sel", "modulos"]);
  expect(s.config).toMatchObject({ modo: "normal", nvid: 30, produto_nome: "Blusa feminina", producao: { status: "pronto", n_videos: 2 } });
});

it("comentários só com autor em hash; datas do SQLite no fuso de São Paulo", async () => {
  const p = transformar(await fontes());
  const c = p.linhas.comentarios.find((l) => l.legado_id === "c1")!;
  expect(c.autor_hash).toBe("hash1");
  expect(c.publicado_em).toBe("2026-11-04T09:00:00-03:00");
  expect(c.ela_respondeu).toBe(true);
  const d = p.linhas.desempenho_videos.find((l) => l.legado_id === "7002")!;
  expect(d.produto_legado_id).toBeNull();
  expect(d.publicado_em).toBe("2026-11-03T00:00:00-03:00");
});

it("agenda do SQLite vira documento agenda_antiga, não agenda", async () => {
  const p = transformar(await fontes());
  expect(p.linhas.agenda.map((l) => l.legado_id)).toEqual(["d_2026-11-24"]);
  const doc = p.linhas.documentos_legado.find((l) => l.tipo === "agenda_antiga")!;
  expect(JSON.parse(doc.conteudo as string)).toHaveLength(2);
  expect(p.linhas.documentos_legado.map((l) => l.tipo).sort()).toEqual(["agenda_antiga", "analise", "tsv"]);
});

it("a fixture continua igual ao formato real (sanidade)", () => {
  expect(Object.keys(nuvemFixture().colecoes).sort()).toEqual(["agenda", "amostras", "posts", "producao", "roteiros", "sessoes"]);
});

it("edição com campos extras guarda tudo: antes_*/depois_* junto do antes/depois, o resto no depois", async () => {
  const f = await fontes();
  const s1 = f.nuvem.sessoes[0] as { edicoes: Record<string, unknown>[] };
  s1.edicoes.push({ acao: "trocar", kind: "ganchos", slot: 1, antes: "X", depois: "Y", antes_headline: "HX", depois_headline: "HY", ts: 1795485700000 });
  s1.edicoes.push({ acao: "config", kind: "config", antes: 30, depois: 40, corpo: "inteiro", nvid: 40, ts: 1795485800000 });
  const p = transformar(f);
  expect(p.linhas.eventos.find((l) => l.criado_em === new Date(1795485700000).toISOString())).toMatchObject({
    antes: { valor: "X", headline: "HX" },
    depois: { valor: "Y", headline: "HY" },
  });
  expect(p.linhas.eventos.find((l) => l.criado_em === new Date(1795485800000).toISOString())).toMatchObject({
    antes: { valor: 30 },
    depois: { valor: 40, corpo: "inteiro", nvid: 40 },
  });
  // sem extras, antes/depois continuam o valor puro
  expect(p.linhas.eventos.find((l) => l.criado_em === new Date(1795485644659).toISOString())).toMatchObject({ antes: "A", depois: "B" });
});

it("arquivo .json da pasta de desempenho vira documento do tipo json", async () => {
  const f = await fontes();
  f.documentos.push({ caminho: "desempenho/videos.json", conteudo: "[]", sha256: "x" });
  const p = transformar(f);
  expect(p.linhas.documentos_legado.find((l) => l.legado_id === "desempenho/videos.json")).toMatchObject({ tipo: "json" });
});

it("período do GMV desconhecido (\"?\") vira nulo, sem quebrar a importação", async () => {
  const f = await fontes();
  f.sqlite.gmv.push({ video_id: null, titulo: "post sem período", periodo_ini: "?", periodo_fim: "?", gmv: 715.53, itens: 1, views_app: null, fonte: "print (período não informado)" });
  const p = transformar(f);
  const g = p.linhas.gmv.find((l) => l.titulo === "post sem período")!;
  expect(g).toMatchObject({ periodo_ini: null, periodo_fim: null, valor: 715.53, fonte: "print (período não informado)" });
});

it("chave das referências: id no catálogo, @ nos creators e a posição nas outras listas (o h dos vídeos é o gancho)", async () => {
  const f = await fontes();
  f.curadoria.videos = [{ h: "mesmo gancho", l: "u1" }, { h: "mesmo gancho", l: "u2" }];
  const p = transformar(f);
  expect(p.linhas.referencias.filter((l) => l.tipo === "video").map((l) => l.chave)).toEqual(["0", "1"]);
  expect(p.linhas.referencias.find((l) => l.tipo === "catalogo")?.chave).toBe("c1");
  expect(p.linhas.referencias.find((l) => l.tipo === "creator")?.chave).toBe("@a");
});

it("nada da fonte se perde: produto só do SQLite guarda preço e apelido; comentário e resposta guardam as datas de coleta", async () => {
  const p = transformar(await fontes());
  const prod = p.linhas.produtos.find((l) => l.legado_id === "111")!;
  expect((prod.dados as { origem_bruta: Record<string, unknown> }).origem_bruta).toMatchObject({ preco: "R$ 50", apelido: "calça" });
  expect((p.linhas.comentarios.find((l) => l.legado_id === "c1")!.dados as Record<string, unknown>).coletado_em).toBe("2026-11-25");
  expect((p.linhas.respostas_roteiro[0].dados as Record<string, unknown>).criado_em).toBe("2026-11-05");
});

it("coluna nova no SQLite ou campo novo na agenda: para com a lista em vez de descartar", async () => {
  const f = await fontes();
  f.sqlite.comentarios[0] = { ...f.sqlite.comentarios[0], coluna_nova: "x" };
  f.nuvem.agenda[0] = { ...f.nuvem.agenda[0], obs: "y" };
  expect(() => transformar(f)).toThrow(/comentarios.*coluna_nova/);
  expect(() => transformar(f)).toThrow(/agenda d_2026-11-24.*obs/);
});

it("edição sem data (ts) é problema, não vira data de hoje", async () => {
  const f = await fontes();
  (f.nuvem.sessoes[0] as { edicoes: Record<string, unknown>[] }).edicoes.push({ acao: "trocar", kind: "ganchos", slot: 0, antes: "x", depois: "y" });
  expect(() => transformar(f)).toThrow(/edição.*sem data/);
});
