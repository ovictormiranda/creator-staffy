import { describe, expect, it } from "vitest";
import type { BrutoA, JobA, VideoA } from "@/lib/acervo/tipos";
import { roteiroExemplo } from "@/lib/preparacao/__dourado__/fixtures";
import type { ResumoSessao } from "./etapas";
import { estadoIa, paginaDoProduto, type EntradaPagina } from "./pagina";

const agora = new Date("2026-12-05T12:00:00Z");
const s = (x: Partial<ResumoSessao> = {}): ResumoSessao => ({
  id: "s1",
  produtoId: "p1",
  status: "validado",
  criadaEm: "2026-12-03T12:00:00Z",
  teste: false,
  naLixeira: false,
  tipo: "normal",
  andando: false,
  total: 30,
  pendentes: 0,
  aprovados: 28,
  postados: 25,
  ganchos: 16,
  ganchosFeitos: 16,
  ...x,
});
const job = (x: Partial<JobA>): JobA => ({
  id: "j1",
  sessaoId: "s1",
  status: "pronto",
  etapa: null,
  progresso: null,
  iniciadoEm: null,
  proximaEm: null,
  criadoEm: "2026-12-04T10:00:00Z",
  terminadoEm: "2026-12-04T11:00:00Z",
  motivo: null,
  nivel: "pro",
  custoIaUsd: 0,
  log: [],
  barrados: [],
  ...x,
});
const video = (x: Partial<VideoA>): VideoA => ({
  id: "v",
  sessaoId: "s1",
  jobId: "j1",
  n: 1,
  nome: null,
  status: "pendente",
  motivo: null,
  postadoEm: null,
  headline: "",
  legenda: "",
  hashtags: "",
  temArquivo: true,
  temCapa: true,
  criadoEm: "2026-12-04T11:00:00Z",
  ...x,
});
const bruto = (x: Partial<BrutoA>): BrutoA => ({
  id: "b1",
  sessaoId: "s1",
  nome: "IMG_1.MOV",
  tamanho: 10,
  duracaoS: 312,
  status: "enviado",
  criadoEm: "2026-12-03T13:00:00Z",
  apagado: false,
  take: false,
  ...x,
});
const base = (x: Partial<EntradaPagina> = {}): EntradaPagina => ({
  produto: {
    id: "p1",
    nome: "Regata",
    nicho: "Moda",
    dados: {},
    criadoEm: "2026-11-20T12:00:00Z",
  },
  tenho: true,
  roteiro: {
    ...roteiroExemplo(),
    origem: "ia",
    contexto: ["Mostre o caimento.", "Produto adicionado por você."],
  },
  resumos: [],
  acervo: { brutos: [], jobs: [], videos: [] },
  capaVideoId: null,
  agora,
  ...x,
});

describe("estadoIa", () => {
  it("montando há mais de 5 min vira falhou", () => {
    expect(
      estadoIa(
        { curadoria_ia: { estado: "montando", desde: "2026-12-05T11:58:00Z" } },
        agora,
      ),
    ).toBe("montando");
    expect(
      estadoIa(
        { curadoria_ia: { estado: "montando", desde: "2026-12-05T11:54:00Z" } },
        agora,
      ),
    ).toBe("falhou");
    expect(
      estadoIa({ curadoria_ia: { estado: "pronta", desde: "x" } }, agora),
    ).toBe("pronta");
    expect(estadoIa({}, agora)).toBeNull();
  });
});

describe("paginaDoProduto", () => {
  it("cabeçalho, marcas e curadoria com as ideias da IA", () => {
    const p = paginaDoProduto(base());
    expect(p.fotos).toBe(0);
    expect(paginaDoProduto(base({ produto: { ...base().produto, dados: { fotos: [{ id: "a", chave: "k" }, { id: "b", chave: "k2" }] } } })).fotos).toBe(2);
    expect(p.cabecalho).toMatchObject({
      nome: "Regata",
      nicho: "Moda",
      desde: "20/11",
      fotoUrl: null,
    });
    expect(p.marcas).toEqual({ tenho: true, gravado: false });
    expect(p.etapa).toBeNull();
    expect(p.curadoria).toMatchObject({
      ganchos: 20,
      modulos: 14,
      ctas: 6,
      origem: "montada pela IA",
      ideias: ["Mostre o caimento."],
      estadoIa: null,
    });
    expect(p.abrirCuradoriaHref).toBe("/app/sessao/nova?produto=p1");
  });
  it("sem roteiro: estado da IA e nada para abrir enquanto monta", () => {
    const p = paginaDoProduto(
      base({
        roteiro: null,
        produto: {
          ...base().produto,
          dados: {
            curadoria_ia: { estado: "montando", desde: "2026-12-05T11:59:00Z" },
          },
        },
      }),
    );
    expect(p.curadoria).toMatchObject({
      ganchos: 0,
      origem: null,
      estadoIa: "montando",
    });
    expect(p.abrirCuradoriaHref).toBeNull();
  });
  it("sessão em curadoria: Abrir vai para ela; gravado marca quando passou da gravação", () => {
    const p = paginaDoProduto(
      base({
        resumos: [
          s({
            id: "s2",
            status: "preparando",
            total: 0,
            aprovados: 0,
            postados: 0,
            criadaEm: "2026-12-05T10:00:00Z",
          }),
          s(),
        ],
      }),
    );
    expect(p.abrirCuradoriaHref).toBe("/app/sessao/s2");
    expect(p.marcas.gravado).toBe(true);
    expect(p.etapa).toBe("curadoria");
    expect(p.placar).toEqual({
      produzidos: 30,
      aprovados: 28,
      postados: 25,
      faltam: 3,
    });
  });
  it("brutos com ▶ Ver e quem manda para edição; testes ficam de fora", () => {
    const p = paginaDoProduto(
      base({
        resumos: [s({ status: "bruto" }), s({ id: "t", teste: true })],
        acervo: {
          brutos: [bruto({}), bruto({ id: "b9", sessaoId: "t" })],
          jobs: [],
          videos: [],
        },
      }),
    );
    expect(p.brutos).toEqual([
      {
        id: "b1",
        nome: "IMG_1.MOV",
        duracaoS: 312,
        criadoEm: "2026-12-03T13:00:00Z",
        sessaoId: "s1",
        verHref: "/api/media/bruto/b1",
        mandarHref: "/app/sessao/s1",
      },
    ]);
  });
  it("edições: nome, PRO MAX, revisados e o botão", () => {
    const p = paginaDoProduto(
      base({
        resumos: [s({ status: "validando", pendentes: 1 })],
        acervo: {
          brutos: [],
          jobs: [job({ nivel: "pro_max" })],
          videos: [
            video({ id: "a", status: "aprovado" }),
            video({ id: "b", n: 2 }),
          ],
        },
      }),
    );
    expect(p.edicoes).toEqual([
      {
        chave: "j1",
        titulo: "Sessão 1 de Regata · PRO MAX",
        enviadaEm: "2026-12-04T11:00:00Z",
        videos: 2,
        revisados: 1,
        botao: "Revisar",
        href: "/app/sessao/s1?edicao=j1",
      },
    ]);
    expect(p.textosHref).toBe("/app/acervo?parte=editados&sessao=s1");
  });
  it("12: edição nova sem vídeo (PRO MAX parado) aparece em linha própria, acima da PRO", () => {
    const p = paginaDoProduto(
      base({
        resumos: [s({ status: "gravado", pendentes: 25, total: 25 })],
        acervo: {
          brutos: [],
          jobs: [job({}), job({ id: "j2", nivel: "pro_max", status: "precisa_ajuda", criadoEm: "2026-12-05T10:00:00Z", terminadoEm: null })],
          videos: [video({ id: "a" }), video({ id: "b", n: 2 })],
        },
      }),
    );
    expect(p.edicoes.map((e) => e.chave)).toEqual(["j2", "j1"]);
    expect(p.edicoes[0]).toEqual({ chave: "j2", titulo: "Sessão 1 de Regata · Edição 2 · PRO MAX", enviadaEm: "2026-12-05T10:00:00Z", videos: 0, revisados: 0, situacao: "precisou de ajuda", botao: "Ver", href: "/app/sessao/s1" });
    expect(p.edicoes[1]).toMatchObject({ chave: "j1", titulo: "Sessão 1 de Regata · Edição 1", botao: "Revisar", href: "/app/sessao/s1?edicao=j1" });
  });
  it("12: edição nova na fila ou editando também aparece; a que já tem vídeo não duplica", () => {
    const fila = paginaDoProduto(base({ resumos: [s()], acervo: { brutos: [], jobs: [job({}), job({ id: "j2", status: "na_fila", criadoEm: "2026-12-05T10:00:00Z" })], videos: [video({ status: "aprovado" })] } }));
    expect(fila.edicoes[0]).toMatchObject({ chave: "j2", situacao: "na fila" });
    const pronta = paginaDoProduto(base({ resumos: [s()], acervo: { brutos: [], jobs: [job({}), job({ id: "j2", status: "pronto", criadoEm: "2026-12-05T10:00:00Z" })], videos: [video({ status: "aprovado" }), video({ id: "c", jobId: "j2" })] } }));
    expect(pronta.edicoes.map((e) => e.chave)).toEqual(["j2", "j1"]);
    expect(pronta.edicoes[0].situacao).toBeUndefined();
  });
  it("13: PRO, PRO MAX parado e PRO MAX pelo Mac — as três em linhas próprias, numeradas 1, 2, 3", () => {
    const p = paginaDoProduto(
      base({
        resumos: [s({ status: "gravado", pendentes: 25, total: 25 })],
        acervo: {
          brutos: [],
          jobs: [
            job({}),
            job({ id: "j2", nivel: "pro_max", status: "precisa_ajuda", criadoEm: "2026-12-05T10:00:00Z", terminadoEm: null }),
            job({ id: "j3", nivel: "pro_max", worker: "manual", motivo: "PRO MAX pelo Mac", criadoEm: "2026-12-05T12:00:00Z", terminadoEm: "2026-12-05T12:05:00Z" }),
          ],
          videos: [video({ id: "a" }), video({ id: "c", jobId: "j3" })],
        },
      }),
    );
    expect(p.edicoes.map((e) => [e.chave, e.titulo, e.situacao ?? null])).toEqual([
      ["j3", "Sessão 1 de Regata · Edição 3 · PRO MAX pelo Mac", null],
      ["j2", "Sessão 1 de Regata · Edição 2 · PRO MAX", "precisou de ajuda"],
      ["j1", "Sessão 1 de Regata · Edição 1", null],
    ]);
  });
  it("edição toda revisada vira Ver no Acervo", () => {
    const p = paginaDoProduto(
      base({
        resumos: [s()],
        acervo: {
          brutos: [],
          jobs: [job({})],
          videos: [video({ status: "aprovado" })],
        },
      }),
    );
    expect(p.edicoes[0]).toMatchObject({
      botao: "Ver",
      href: "/app/acervo?parte=editados&sessao=s1",
      titulo: "Sessão 1 de Regata",
    });
  });
});
