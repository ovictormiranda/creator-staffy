// @vitest-environment node
import { describe, expect, it } from "vitest";
import { emEdicao, emPreparo, enviosPendentes, faltaPostar, montarHistorico, montarProdutos, paraRevisar, sessaoParaRevisar, type SessaoHoje, type VideoHoje } from "./hoje";

const prod = (id: string, extra = {}) => ({ id, nome: `Produto ${id}`, dados: {}, ...extra });
const ses = (id: string, produtoId: string | null, criada: string, extra: Partial<SessaoHoje> = {}): SessaoHoje => ({
  id, produtoId, status: "validado", criadaEm: criada, teste: false, naLixeira: false, tipo: "normal", ...extra,
});
const vid = (id: string, sessaoId: string, extra: Partial<VideoHoje> = {}): VideoHoje => ({
  id, sessaoId, status: "aprovado", postado: false, temCapa: true, criadoEm: "2026-11-30T12:00:00Z", naLixeira: false, arquivado: false, ...extra,
});

describe("montarProdutos", () => {
  it("entra quem tem amostra 'tenho' ou alguma sessão; ordem pela sessão mais recente", () => {
    const cards = montarProdutos(
      [prod("a"), prod("b"), prod("c"), prod("d")],
      [{ produtoId: "c", status: "tenho" }, { produtoId: "d", status: "pedi" }],
      [ses("s1", "a", "2026-11-24T10:00:00Z"), ses("s2", "b", "2026-11-30T10:00:00Z")],
      [],
    );
    expect(cards.map((c) => c.id)).toEqual(["b", "a", "c"]);
  });
  it("números sem testes e sem lixeira; foto escolhida apagada cai no aprovado mais recente", () => {
    const videos = [
      vid("v1", "s1", { criadoEm: "2026-11-24T10:00:00Z" }),
      vid("v2", "s1", { criadoEm: "2026-11-25T10:00:00Z", postado: true }),
      vid("v3", "s1", { status: "pendente", criadoEm: "2026-11-26T10:00:00Z" }),
      vid("v4", "s1", { naLixeira: true }),
      vid("v5", "sT"),
    ];
    const [c] = montarProdutos([prod("a", { dados: { foto_video_id: "sumiu" } })], [], [ses("s1", "a", "2026-11-24T10:00:00Z"), ses("sT", "a", "2026-11-28T10:00:00Z", { teste: true })], videos);
    expect(c).toEqual({ id: "a", nome: "Produto a", fotoVideoId: "v2", sessoes: 1, videos: 3, aprovados: 2, postados: 1 });
  });
  it("produtos com foto vêm antes dos sem vídeo (a fileira não abre com cards vazios)", () => {
    const cards = montarProdutos(
      [prod("a"), prod("b")],
      [],
      [ses("s1", "a", "2026-11-24T10:00:00Z"), ses("s2", "b", "2026-11-30T10:00:00Z", { status: "preparando" })],
      [vid("v1", "s1")],
    );
    expect(cards.map((c) => c.id)).toEqual(["a", "b"]);
  });
  it("usa a foto escolhida quando ela ainda existe; apelido no lugar do nome", () => {
    const [c] = montarProdutos([prod("a", { dados: { foto_video_id: "v1", apelido: "Vestido azul" } })], [], [ses("s1", "a", "2026-11-24T10:00:00Z")], [vid("v1", "s1"), vid("v2", "s1", { criadoEm: "2026-12-01T00:00:00Z" })]);
    expect([c.fotoVideoId, c.nome]).toEqual(["v1", "Vestido azul"]);
  });
});

describe("montarHistorico", () => {
  const sessoes = [
    ses("s1", "a", "2026-11-24T10:00:00Z"),
    ses("s2", "b", "2026-11-30T10:00:00Z", { status: "preparando" }),
    ses("s3", "a", "2026-11-26T10:00:00Z", { status: "bruto" }),
    ses("sT", "a", "2026-11-28T10:00:00Z", { teste: true }),
  ];
  const videos = [vid("v1", "s1", { postado: true }), vid("v2", "s1"), vid("v3", "s3", { status: "pendente" })];
  const nomes = new Map([["a", "Vestido"], ["b", "Blusa"]]);
  it("todos, mais recentes primeiro, sem testes por padrão", () => {
    expect(montarHistorico(sessoes, videos, nomes, "todos", false).map((l) => l.sessaoId)).toEqual(["s2", "s3", "s1"]);
    expect(montarHistorico(sessoes, videos, nomes, "todos", true).map((l) => l.sessaoId)).toEqual(["s2", "sT", "s3", "s1"]);
  });
  it("gravados = bruto em diante; postados = pelo menos um vídeo postado", () => {
    expect(montarHistorico(sessoes, videos, nomes, "gravados", false).map((l) => l.sessaoId)).toEqual(["s3", "s1"]);
    expect(montarHistorico(sessoes, videos, nomes, "postados", false).map((l) => l.sessaoId)).toEqual(["s1"]);
  });
  it("linha traz título, dia local e contagens", () => {
    const l = montarHistorico(sessoes, videos, nomes, "postados", false)[0];
    expect(l).toEqual({ sessaoId: "s1", titulo: "Vestido", dia: "2026-11-24", status: "validado", videos: 2, aprovados: 2, postados: 1, teste: false });
  });
});

describe("paraRevisar", () => {
  it("conta pendentes fora da lixeira e do arquivo", () => {
    expect(paraRevisar([vid("1", "s", { status: "pendente" }), vid("2", "s", { status: "pendente", naLixeira: true }), vid("3", "s", { status: "pendente", arquivado: true }), vid("4", "s")])).toBe(1);
  });
});

describe("emPreparo", () => {
  it("vale até o envio do bruto; mandada para edição não entra", () => {
    const s = (id: string, status: string, criadaEm: string): SessaoHoje => ({ id, produtoId: "p", status, criadaEm, teste: false, naLixeira: false, tipo: "normal" });
    expect(emPreparo([s("a", "gravando", "2026-12-01")])).toEqual({ p: { id: "a", status: "gravando" } });
    expect(emPreparo([s("a", "bruto", "2026-12-01")])).toEqual({ p: { id: "a", status: "bruto" } });
    expect(emPreparo([s("a", "gravado", "2026-12-01")])).toEqual({});
  });
  it("a sessão normal mais recente em preparo de cada produto (sem teste, lixeira ou vídeo único)", () => {
    const s = (id: string, produtoId: string, status: string, criadaEm: string, extra: Partial<SessaoHoje> = {}): SessaoHoje => ({ id, produtoId, status, criadaEm, teste: false, naLixeira: false, tipo: "normal", ...extra });
    expect(
      emPreparo([
        s("a", "p1", "preparando", "2026-12-01"),
        s("b", "p1", "pronto", "2026-12-02"),
        s("c", "p2", "gravado", "2026-12-02"),
        s("d", "p3", "preparando", "2026-12-02", { teste: true }),
        s("e", "p4", "preparando", "2026-12-02", { tipo: "unico" }),
        s("f", "p5", "preparando", "2026-12-02", { naLixeira: true }),
      ]),
    ).toEqual({ p1: { id: "b", status: "pronto" } });
  });
});

describe("enviosPendentes", () => {
  it("sessões esperando o bruto (avulso também), sem teste nem lixeira", () => {
    const s = (id: string, status: string, extra: Partial<SessaoHoje> = {}): SessaoHoje => ({ id, produtoId: null, status, criadaEm: "2026-12-02", teste: false, naLixeira: false, tipo: "avulso", ...extra });
    const nomes = new Map([["p", "Blusa"]]);
    expect(
      enviosPendentes([s("a", "bruto"), s("b", "bruto", { tipo: "normal", produtoId: "p" }), s("c", "gravado"), s("d", "bruto", { teste: true }), s("e", "bruto", { naLixeira: true })], nomes),
    ).toEqual([
      { id: "a", titulo: "Vídeo avulso" },
      { id: "b", titulo: "Blusa" },
    ]);
  });
});

describe("faltaPostar e sessaoParaRevisar", () => {
  it("conta aprovados não postados, fora da lixeira e dos arquivados", () => {
    expect(faltaPostar([vid("1", "s"), vid("2", "s", { postado: true }), vid("3", "s", { status: "pendente" }), vid("4", "s", { naLixeira: true }), vid("5", "s", { arquivado: true })])).toBe(1);
  });
  it("leva à sessão mais antiga com vídeo pendente", () => {
    const sessoes = [ses("nova", "a", "2026-12-02T10:00:00Z"), ses("velha", "a", "2026-11-20T10:00:00Z"), ses("sem", "a", "2026-11-01T10:00:00Z")];
    const videos = [vid("1", "nova", { status: "pendente" }), vid("2", "velha", { status: "pendente" }), vid("3", "sem")];
    expect(sessaoParaRevisar(videos, sessoes)).toBe("velha");
    expect(sessaoParaRevisar([vid("3", "sem")], sessoes)).toBeNull();
  });
});

describe("emEdicao", () => {
  it("mandadas para edição ainda sem vídeo", () => {
    const sessoes = [ses("a", "p1", "2026-12-01T10:00:00Z", { status: "gravado" }), ses("b", "p2", "2026-12-01T10:00:00Z", { status: "gravado" }), ses("c", "p1", "2026-12-01T10:00:00Z", { status: "bruto" })];
    expect(emEdicao(sessoes, [vid("v", "b")], new Map([["p1", "Saia"]]))).toEqual([{ id: "a", titulo: "Saia" }]);
  });
});
