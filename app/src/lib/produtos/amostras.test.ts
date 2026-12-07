import { describe, expect, it } from "vitest";
import { hojeLocal } from "@/lib/agenda/tempo";
import { entregasPorProduto, ordemAmostras, situacaoAmostra, type AmostraBase, type Entrega, principal, situacoesDoProduto } from "./amostras";

const a = (x: Partial<AmostraBase> = {}): AmostraBase => ({ produtoId: "p1", controle: "prazo", recebidoEm: "2026-12-06", prazoDias: 14, ...x });
const e = (feitoEm: string, tipo: Entrega["tipo"] = "video", origem: Entrega["origem"] = "manual", id = feitoEm): Entrega => ({ id, tipo, feitoEm, origem });

describe("situacaoAmostra", () => {
  it("recebeu 06/12 vence 20/12", () => {
    const s = situacaoAmostra(a(), [], "2026-12-18");
    expect(s).toMatchObject({ estado: "contando", venceEm: "2026-12-20", faltam: 2, tom: "laranja", rotulo: "faltam 2 dias · 20/12" });
  });
  it("cinco dias é amarelo e seis é neutro", () => {
    expect(situacaoAmostra(a(), [], "2026-12-15").tom).toBe("amarelo");
    expect(situacaoAmostra(a(), [], "2026-12-14")).toMatchObject({ tom: "neutro", rotulo: "faltam 6 dias · 20/12" });
    expect(situacaoAmostra(a(), [], "2026-12-19").rotulo).toBe("falta 1 dia · 20/12");
  });
  it("último dia", () => {
    expect(situacaoAmostra(a(), [], "2026-12-20")).toMatchObject({ estado: "contando", faltam: 0, rotulo: "último dia", tom: "laranja" });
  });
  it("vencido", () => {
    expect(situacaoAmostra(a(), [], "2026-12-21")).toMatchObject({ estado: "vencido", faltam: -1, rotulo: "venceu há 1 dia", tom: "vermelho" });
    expect(situacaoAmostra(a(), [], "2026-12-23").rotulo).toBe("venceu há 3 dias");
  });
  it("cumprido", () => {
    const s = situacaoAmostra(a(), [e("2026-12-09")], "2026-12-18");
    expect(s).toMatchObject({ estado: "cumprido", diasAteCumprir: 3, rotulo: "vídeo em 09/12 (3 dias)", tom: "neutro" });
    expect(situacaoAmostra(a(), [e("2026-12-06", "live")], "2026-12-18").rotulo).toBe("live em 06/12 (no mesmo dia)");
  });
  it("cumprido com duas entregas", () => {
    const s = situacaoAmostra(a(), [e("2026-12-12", "live"), e("2026-12-09", "video", "app")], "2026-12-18");
    expect(s).toMatchObject({ estado: "cumprido", primeira: { feitoEm: "2026-12-09", origem: "app" } });
  });
  it("cumprido com atraso", () => {
    const s = situacaoAmostra(a(), [e("2026-12-22")], "2026-12-23");
    expect(s).toMatchObject({ estado: "cumprido_atraso", diasAteCumprir: 16, rotulo: "vídeo em 22/12 · 16 dias, com atraso" });
  });
  it("entrega antes do recebimento não conta", () => {
    expect(situacaoAmostra(a(), [e("2026-12-05")], "2026-12-18").estado).toBe("contando");
  });
  it("sem linha = antigo; aguardando", () => {
    expect(situacaoAmostra(null, [], "2026-12-18")).toMatchObject({ estado: "antigo", rotulo: "antigo", venceEm: null, faltam: null });
    expect(situacaoAmostra(a({ controle: "aguardando", recebidoEm: null }), [], "2026-12-18")).toMatchObject({ estado: "aguardando", rotulo: "ainda não recebi" });
  });
  it("prazo diferente de 14 vale", () => {
    expect(situacaoAmostra(a({ prazoDias: 7 }), [], "2026-12-10").venceEm).toBe("2026-12-13");
  });
  it("situacaoAmostra usa o dia de Brasília às 23h30", () => {
    const hoje = hojeLocal(new Date("2026-12-19T02:30:00Z"));
    expect(hoje).toBe("2026-12-18");
    expect(situacaoAmostra(a(), [], hoje).faltam).toBe(2);
  });
});

describe("ordemAmostras", () => {
  it("vencido, contando, aguardando, cumprido, antigo", () => {
    const hoje = "2026-12-21";
    const xs = [
      { nome: "Antigo", situacao: situacaoAmostra(null, [], hoje) },
      { nome: "Cumprido velho", situacao: situacaoAmostra(a(), [e("2026-12-08")], hoje) },
      { nome: "Contando 10", situacao: situacaoAmostra(a({ recebidoEm: "2026-12-17" }), [], hoje) },
      { nome: "Vencido 1", situacao: situacaoAmostra(a(), [], hoje) },
      { nome: "Aguardando", situacao: situacaoAmostra(a({ controle: "aguardando", recebidoEm: null }), [], hoje) },
      { nome: "Contando 2", situacao: situacaoAmostra(a({ recebidoEm: "2026-12-09" }), [], hoje) },
      { nome: "Vencido 3", situacao: situacaoAmostra(a({ recebidoEm: "2026-12-04" }), [], hoje) },
      { nome: "Cumprido novo", situacao: situacaoAmostra(a(), [e("2026-12-20")], hoje) },
    ];
    expect(ordemAmostras(xs).map((i) => xs[i].nome)).toEqual([
      "Vencido 3", "Vencido 1", "Contando 2", "Contando 10", "Aguardando", "Cumprido novo", "Cumprido velho", "Antigo",
    ]);
  });
});

describe("entregasPorProduto", () => {
  it("junta as manuais e os vídeos postados no app, no dia de Brasília", () => {
    const r = entregasPorProduto(
      [{ id: "m1", produtoId: "p1", tipo: "live", feitoEm: "2026-12-10" }],
      [{ id: "s1", produtoId: "p1" }, { id: "s2", produtoId: null }],
      [{ id: "v1", sessaoId: "s1", postadoEm: "2026-12-12T02:30:00Z" }, { id: "v2", sessaoId: "s2", postadoEm: "2026-12-12T15:00:00Z" }],
    );
    expect(r).toEqual({
      p1: [
        { id: "m1", tipo: "live", feitoEm: "2026-12-10", origem: "manual" },
        { id: "v1", tipo: "video", feitoEm: "2026-12-11", origem: "app" },
      ],
    });
  });
});

describe("situacoesDoProduto (24: várias amostras por produto)", () => {
  const A = (id: string, recebidoEm: string | null, controle: "prazo" | "aguardando" = "prazo") => ({ id, produtoId: "p", controle, recebidoEm, prazoDias: 14 });
  const E = (id: string, feitoEm: string, amostraId: string | null = null, origem: "manual" | "app" = "manual") => ({ id, tipo: "video" as const, feitoEm, origem, amostraId });
  it("entrega ligada vai para a sua amostra; a sem ligação vai para a recebida mais antiga ainda aberta", () => {
    const r = situacoesDoProduto([A("a2", "2026-12-03"), A("a1", "2026-12-01"), A("a3", null, "aguardando")], [E("e1", "2026-12-04", "a2"), E("e2", "2026-12-05", null, "app")], "2026-12-06");
    expect(r.map((x) => [x.amostra.id, x.situacao.estado])).toEqual([["a1", "cumprido"], ["a2", "cumprido"], ["a3", "aguardando"]]);
  });
  it("vídeo do app só conta uma vez", () => {
    const r = situacoesDoProduto([A("a1", "2026-12-01"), A("a2", "2026-12-02")], [E("e1", "2026-12-05", null, "app")], "2026-12-06");
    expect(r.map((x) => x.situacao.estado)).toEqual(["cumprido", "contando"]);
  });
  it("entrega antes do recebimento não serve para aquela amostra", () => {
    const r = situacoesDoProduto([A("a1", "2026-12-05")], [E("e1", "2026-12-02")], "2026-12-06");
    expect(r[0].situacao.estado).toBe("contando");
  });
  it("principal: a mais urgente em aberto", () => {
    const r = situacoesDoProduto([A("a1", "2026-11-10"), A("a2", "2026-12-05")], [], "2026-12-06");
    expect(principal(r)?.amostra.id).toBe("a1");
    expect(principal([])).toBeNull();
  });
});
