import { describe, expect, it } from "vitest";
import { abrirEdicao, doPeriodo, barradosDoJob, rotuloEdicao, contadores, detalheDoPedido, edicoes, estadoDaGravacao, filtrar, intervalo, lerPeriodo, mover, normalizar, painel } from "./regras";
import type { Acervo, BrutoA, JobA, SessaoA, VideoA } from "./tipos";

const sessao = (o: Partial<SessaoA> = {}): SessaoA => ({ id: "s1", tipo: "normal", status: "bruto", produto: "Saia Midí", criadaEm: "2026-12-01T12:00:00Z", teste: false, naLixeira: false, detalhe: "", ...o });
const bruto = (o: Partial<BrutoA> = {}): BrutoA => ({ id: "b1", sessaoId: "s1", nome: "b.mov", tamanho: 10, duracaoS: 120, status: "enviado", criadoEm: "2026-12-01T12:00:00Z", apagado: false, take: false, ...o });
const job = (o: Partial<JobA> = {}): JobA => ({ id: "j1", sessaoId: "s1", status: "pronto", etapa: null, progresso: null, iniciadoEm: null, proximaEm: null, criadoEm: "2026-12-01T13:00:00Z", terminadoEm: "2026-12-01T14:00:00Z", motivo: null, log: [], barrados: [], nivel: "pro", custoIaUsd: 0, ...o });
const video = (o: Partial<VideoA> = {}): VideoA => ({ id: "v1", sessaoId: "s1", jobId: "j1", n: 1, nome: null, status: "pendente", motivo: null, postadoEm: null, headline: "", legenda: "", hashtags: "", temArquivo: true, temCapa: true, criadoEm: "2026-12-01T14:00:00Z", ...o });
const acervo = (o: Partial<Acervo> = {}): Acervo => ({ sessoes: [], brutos: [], jobs: [], videos: [], ...o });

describe("estadoDaGravacao", () => {
  it("bruto sem arquivo enviado → falta_enviar; com enviado → pronto_para_editar", () => {
    expect(estadoDaGravacao(sessao(), [], [], [])).toBe("falta_enviar");
    expect(estadoDaGravacao(sessao(), [bruto({ status: "enviando" })], [], [])).toBe("falta_enviar");
    expect(estadoDaGravacao(sessao(), [bruto()], [], [])).toBe("pronto_para_editar");
    expect(estadoDaGravacao(sessao(), [bruto(), bruto({ id: "b2", status: "enviando" })], [], [])).toBe("falta_enviar");
  });
  it("job andando → em_edicao, mesmo com vídeos da Edição 1", () => {
    const s = sessao({ status: "gravado" });
    expect(estadoDaGravacao(s, [bruto()], [job({ id: "j0" }), job({ id: "j2", status: "processando", criadoEm: "2026-12-02T10:00:00Z" })], [video({ jobId: "j0" })])).toBe("em_edicao");
  });
  it("ajuda/erro mais recente que o último pronto → precisa_ajuda; senão editado", () => {
    const s = sessao({ status: "gravado" });
    expect(estadoDaGravacao(s, [bruto()], [job({ status: "precisa_ajuda" })], [video()])).toBe("precisa_ajuda");
    expect(estadoDaGravacao(s, [bruto()], [job({ id: "j0", status: "erro", criadoEm: "2026-11-30T10:00:00Z" }), job()], [video()])).toBe("editado");
  });
  it("preparando fica fora de Brutos", () => {
    expect(estadoDaGravacao(sessao({ status: "preparando" }), [], [], [])).toBeNull();
  });
});

describe("edicoes", () => {
  it("sem job é a Edição 1; jobs seguem por data", () => {
    const es = edicoes("s1", [job({ id: "jb", criadoEm: "2026-12-03T10:00:00Z" }), job({ id: "ja", criadoEm: "2026-12-02T10:00:00Z" })], [
      video({ id: "v1", jobId: null }),
      video({ id: "v2", jobId: "jb" }),
      video({ id: "v3", jobId: "ja" }),
    ]);
    expect(es.map((e) => [e.chave, e.numero])).toEqual([["sem-job", 1], ["ja", 2], ["jb", 3]]);
  });
});

describe("edicoes — vídeo com job que não é da sessão", () => {
  it("cai na Edição 1 em vez de sumir", () => {
    const es = edicoes("s1", [], [video({ id: "v9", jobId: "j-sumiu" })]);
    expect(es.map((e) => [e.chave, e.videos.map((v) => v.id)])).toEqual([["sem-job", ["v9"]]]);
  });
});

describe("contadores", () => {
  it("conta gravações e vídeos, ignorando teste e lixeira", () => {
    const a = acervo({
      sessoes: [sessao(), sessao({ id: "s2", status: "gravado" }), sessao({ id: "s3", teste: true }), sessao({ id: "s4", naLixeira: true })],
      jobs: [job({ sessaoId: "s2", status: "na_fila" })],
      videos: [video({ status: "pendente" }), video({ id: "v2", status: "aprovado" }), video({ id: "v3", status: "aprovado", postadoEm: "2026-12-02T12:00:00Z" }), video({ id: "v4", sessaoId: "s3", status: "pendente" })],
    });
    expect(contadores(a)).toEqual({ faltaEnviar: 1, emEdicao: 1, paraRevisar: 1, faltaPostar: 1 });
  });
});

describe("busca", () => {
  it("ignora acento e maiúscula", () => {
    expect(normalizar("Saia Midí")).toBe(normalizar("saia midi"));
    const a = acervo({ sessoes: [sessao(), sessao({ id: "s2", produto: "Blusa" })], videos: [video(), video({ id: "v2", sessaoId: "s2" })] });
    const f = filtrar(a, "MIDI");
    expect(f.sessoes.map((s) => s.id)).toEqual(["s1"]);
    expect(f.videos.map((v) => v.id)).toEqual(["v1"]);
  });
});

describe("período", () => {
  it("semana vai de segunda a domingo", () => {
    expect(intervalo({ tipo: "semana", ref: "2026-12-03" })).toEqual({ de: "2026-11-30", ate: "2026-12-06" });
    expect(intervalo({ tipo: "mes", ref: "2026-12-03" })).toEqual({ de: "2026-12-01", ate: "2026-12-31" });
  });
  it("mover dezembro +1 vai para janeiro do ano seguinte", () => {
    expect(intervalo(mover({ tipo: "mes", ref: "2026-12-15" }, 1))).toEqual({ de: "2027-01-01", ate: "2027-01-31" });
    expect(intervalo(mover({ tipo: "dia", ref: "2026-12-01" }, -1))).toEqual({ de: "2026-11-30", ate: "2026-11-30" });
  });
  it("lerPeriodo com lixo volta para o mês de hoje", () => {
    expect(lerPeriodo(new URLSearchParams("p=xx&d=abc"), "2026-12-03")).toEqual({ tipo: "mes", ref: "2026-12-03" });
    expect(lerPeriodo(new URLSearchParams("p=de&d=2026-12-01&ate=2026-12-10"), "2026-12-03")).toEqual({ tipo: "de", de: "2026-12-01", ate: "2026-12-10" });
  });
});

describe("painel", () => {
  it("mês vazio → zeros, aprovação null, 31 dias", () => {
    const p = painel(acervo(), { tipo: "mes", ref: "2026-12-03" });
    expect(p.brutos + p.editados + p.postados + p.produtos).toBe(0);
    expect(p.aprovacao).toBeNull();
    expect(p.porDia).toHaveLength(31);
  });
  it("aprovação = aprovados ÷ revisados entre os editados no período; postado pelo dia de Brasília", () => {
    const a = acervo({
      sessoes: [sessao({ status: "validado" })],
      brutos: [bruto()],
      jobs: [job()],
      videos: [
        video({ id: "a1", status: "aprovado", postadoEm: "2026-12-02T01:30:00Z" }),
        video({ id: "a2", status: "aprovado" }),
        video({ id: "a3", status: "aprovado" }),
        video({ id: "r1", status: "reprovado" }),
        video({ id: "p1", status: "pendente" }),
      ],
    });
    const p = painel(a, { tipo: "mes", ref: "2026-12-03" });
    expect(p.aprovacao).toBe(0.75);
    expect(p.editados).toBe(5);
    expect(p.brutos).toBe(1);
    expect(p.minutos).toBe(2);
    expect(p.faltaPostar).toBe(2);
    expect(p.porProduto).toEqual([{ produto: "Saia Midí", n: 5 }]);
    expect(p.porDia.find((d) => d.dia === "2026-12-01")?.n).toBe(1);
    const nov = painel(a, { tipo: "dia", ref: "2026-12-01" });
    expect(nov.postados).toBe(1);
  });
});

describe("detalheDoPedido", () => {
  it("avulso mostra o pedido; normal mostra a montagem", () => {
    expect(detalheDoPedido("avulso", { pedido: { o_que: { cortes: true, audio: true, textos: false, curto: false }, obs: "tirar o começo" } })).toBe("Pedido: cortes, áudio · “tirar o começo”");
    expect(detalheDoPedido("normal", { modo: "aleatorio" })).toBe("Montagem: aleatório");
  });
});

describe("abrirEdicao", () => {
  const vs = [{ id: "a", jobId: null }, { id: "b", jobId: "j1" }, { id: "c", jobId: "j2" }, { id: "d", jobId: "j-sumiu" }];
  const js = [{ id: "j2", criadoEm: "2026-12-03T10:00:00Z" }, { id: "j1", criadoEm: "2026-12-02T10:00:00Z" }];
  it("sem pedido abre a mais recente", () => {
    const r = abrirEdicao(vs, js, null);
    expect(r.edicoes).toEqual([{ chave: "sem-job", numero: 1, rotulo: "Edição 1" }, { chave: "j1", numero: 2, rotulo: "Edição 2" }, { chave: "j2", numero: 3, rotulo: "Edição 3" }]);
    expect(r.atual).toBe("j2");
    expect(r.ids).toEqual(["c"]);
  });
  it("pedida existente abre ela; inexistente cai na mais recente", () => {
    expect(abrirEdicao(vs, js, "sem-job").ids).toEqual(["a", "d"]);
    expect(abrirEdicao(vs, js, "xx").atual).toBe("j2");
    expect(abrirEdicao([], [], null)).toEqual({ edicoes: [], atual: null, ids: [], paradas: [] });
  });
});

describe("barrado (08b)", () => {
  const a = acervo({
    sessoes: [sessao({ status: "gravado" })],
    brutos: [bruto()],
    jobs: [job({ status: "precisa_ajuda" })],
    videos: [video({ id: "b", status: "barrado", motivo: "palavra" }), video({ id: "p", status: "aprovado" })],
  });
  it("fica fora dos contadores, do painel e das edições", () => {
    expect(contadores(a).paraRevisar).toBe(0);
    expect(painel(a, { tipo: "mes", ref: "2026-12-03" }).editados).toBe(1);
    expect(edicoes("s1", a.jobs, a.videos)[0].videos.map((v) => v.id)).toEqual(["p"]);
  });
  it("só barrado não conta como editado", () => {
    expect(estadoDaGravacao(a.sessoes[0], a.brutos, [job({ status: "pronto" })], [video({ status: "barrado" })])).not.toBe("editado");
  });
  it("barradosDoJob lista os barrados da edição", () => {
    expect(barradosDoJob("j1", a.videos).map((v) => v.id)).toEqual(["b"]);
  });
});


describe("13: edições PRO, PRO MAX parado e PRO MAX pelo Mac", () => {
  const js = [
    job({ id: "pro", criadoEm: "2026-12-04T10:00:00Z" }),
    job({ id: "max", criadoEm: "2026-12-04T12:00:00Z", status: "precisa_ajuda", nivel: "pro_max" }),
    job({ id: "mac", criadoEm: "2026-12-05T10:00:00Z", nivel: "pro_max", worker: "manual", motivo: "PRO MAX pelo Mac" }),
  ];
  const vs = [video({ id: "a", jobId: "pro" }), video({ id: "b", jobId: "mac", n: 1 })];
  it("a edição parada conta na numeração; a do Mac é a 3 e leva a observação", () => {
    const es = edicoes("s1", js, vs);
    expect(es.map((e) => [e.chave, e.numero])).toEqual([["pro", 1], ["mac", 3]]);
    expect(rotuloEdicao(es[1])).toBe("Edição 3 · PRO MAX pelo Mac");
    expect(rotuloEdicao(es[0])).toBe("Edição 1");
    expect(rotuloEdicao({ numero: 2, nivel: "pro_max" })).toBe("Edição 2 · PRO MAX");
  });
  it("motivo de um editar de novo (pedido do app) não vira observação", () => {
    const es = edicoes("s1", [job({ id: "x", motivo: "cortou errado" })], [video({ jobId: "x" })]);
    expect(es[0].obs).toBeUndefined();
  });
  it("abrirEdicao numera igual, dá o rótulo e lista as paradas sem vídeo", () => {
    const r = abrirEdicao(
      vs.map((v) => ({ id: v.id, jobId: v.jobId })),
      js.map((j) => ({ id: j.id, criadoEm: j.criadoEm, status: j.status, nivel: j.nivel, worker: j.worker, motivo: j.motivo })),
      "pro",
    );
    expect(r.edicoes).toEqual([
      { chave: "pro", numero: 1, rotulo: "Edição 1" },
      { chave: "mac", numero: 3, rotulo: "Edição 3 · PRO MAX pelo Mac" },
    ]);
    expect(r.atual).toBe("pro");
    expect(r.paradas).toEqual([{ id: "max", numero: 2, status: "precisa_ajuda", nivel: "pro_max" }]);
  });
});

describe("doPeriodo (22)", () => {
  const ss = [{ id: "s1", tipo: "normal", status: "validado", produto: "Kit", criadaEm: "2026-11-01T12:00:00Z", teste: false, naLixeira: false, detalhe: "" }];
  const a = {
    sessoes: ss,
    brutos: [
      { id: "b1", sessaoId: "s1", nome: "a", tamanho: 1, duracaoS: 60, status: "enviado", criadoEm: "2026-12-02T15:00:00Z", apagado: false, take: false },
      { id: "b2", sessaoId: "s1", nome: "b", tamanho: 1, duracaoS: 60, status: "enviado", criadoEm: "2026-11-02T15:00:00Z", apagado: false, take: false },
    ],
    jobs: [{ id: "j1", sessaoId: "s1", status: "pronto", etapa: null, progresso: null, iniciadoEm: null, proximaEm: null, criadoEm: "2026-12-03T15:00:00Z", terminadoEm: "2026-12-03T16:00:00Z", motivo: null, log: [], barrados: [], nivel: "pro", custoIaUsd: 0 }],
    videos: [
      { id: "v1", sessaoId: "s1", jobId: "j1", n: 1, nome: null, status: "aprovado", motivo: null, postadoEm: "2026-12-04T12:00:00-03:00", headline: "", legenda: "", hashtags: "", temArquivo: true, temCapa: false, criadoEm: "2026-12-03T16:00:00Z" },
      { id: "v2", sessaoId: "s1", jobId: "j1", n: 2, nome: null, status: "aprovado", motivo: null, postadoEm: "2026-11-20T12:00:00-03:00", headline: "", legenda: "", hashtags: "", temArquivo: true, temCapa: false, criadoEm: "2026-12-03T16:00:00Z" },
    ],
  } as unknown as Parameters<typeof painel>[0];
  const dez = { tipo: "mes" as const, ref: "2026-12-03" };
  it("recorte bate com os números do painel", () => {
    const p = painel(a, dez);
    // o recorte limita as gravações às que mandaram bruto no período; os arquivos ficam todos (o estado usa tudo)
    const outra = { ...ss[0], id: "s2", produto: "Boné" };
    const r = doPeriodo({ ...a, sessoes: [...ss, outra] }, dez, "brutos");
    expect(r.sessoes.map((s) => s.id)).toEqual(["s1"]);
    expect(r.brutos).toHaveLength(2);
    expect(doPeriodo(a, dez, "editados").videos).toHaveLength(p.editados);
    expect(doPeriodo(a, dez, "postados").videos.map((v) => v.id)).toEqual(["v1"]);
    expect(doPeriodo(a, dez, "postados").videos).toHaveLength(p.postados);
  });
});
