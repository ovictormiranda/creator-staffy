import { describe, expect, it } from "vitest";
import type { ResumoSessao } from "@/lib/produtos/etapas";
import { montarPlanejamento, passoDoPlanejamento } from "./passo";

const s = (x: Partial<ResumoSessao>): ResumoSessao => ({
  id: "s1", produtoId: "p", status: "preparando", criadaEm: "2026-12-05T12:00:00Z", teste: false, naLixeira: false, tipo: "normal",
  andando: false, total: 0, pendentes: 0, aprovados: 0, postados: 0, ganchos: 16, ganchosFeitos: 0, ...x,
});
const ADD = "2026-12-04T12:00:00Z";

describe("passoDoPlanejamento (21)", () => {
  it("sem roteiro e sem sessão → Fazer curadoria", () => {
    expect(passoDoPlanejamento("p", { temRoteiro: false }, [], ADD)).toEqual({ passo: "curadoria", rotulo: "Fazer curadoria", href: "/app/produtos/p#sec-curadoria" });
  });
  it("com roteiro e sem sessão → Iniciar gravação (cria a sessão)", () => {
    expect(passoDoPlanejamento("p", { temRoteiro: true }, [], ADD)).toEqual({ passo: "gravar", rotulo: "Iniciar gravação", href: "/app/sessao/nova?produto=p" });
  });
  it("sessão em curadoria → Iniciar gravação na sessão; gravando → Continuar gravação", () => {
    expect(passoDoPlanejamento("p", { temRoteiro: true }, [s({ status: "pronto" })], ADD)).toMatchObject({ passo: "gravar", rotulo: "Iniciar gravação", href: "/app/sessao/s1" });
    expect(passoDoPlanejamento("p", { temRoteiro: true }, [s({ status: "gravando" })], ADD)).toMatchObject({ passo: "gravar", rotulo: "Continuar gravação", href: "/app/sessao/s1" });
    expect(passoDoPlanejamento("p", { temRoteiro: false }, [s({ status: "preparando" })], ADD)).toMatchObject({ passo: "curadoria", rotulo: "Continuar curadoria" });
  });
  it("bruto gravado → Enviar para edição", () => {
    expect(passoDoPlanejamento("p", { temRoteiro: true }, [s({ status: "bruto" })], ADD)).toMatchObject({ passo: "enviar", rotulo: "Enviar para edição", href: "/app/sessao/s1" });
  });
  it("edição andando → Em edição, sem link", () => {
    expect(passoDoPlanejamento("p", { temRoteiro: true }, [s({ status: "gravado", andando: true })], ADD)).toEqual({ passo: "editando", rotulo: "Em edição" });
  });
  it("edição pronta → Iniciar revisão", () => {
    expect(passoDoPlanejamento("p", { temRoteiro: true }, [s({ status: "validando", total: 30, pendentes: 30 })], ADD)).toMatchObject({ passo: "revisar", rotulo: "Iniciar revisão" });
  });
  it("revisão concluída → concluído (sai da lista)", () => {
    expect(passoDoPlanejamento("p", { temRoteiro: true }, [s({ status: "validado", total: 30, aprovados: 30 })], ADD).passo).toBe("concluido");
  });
  it("produto já gravado antes de entrar começa em gravar", () => {
    const antiga = s({ status: "validado", total: 30, aprovados: 30, criadaEm: "2026-12-01T12:00:00Z" });
    expect(passoDoPlanejamento("p", { temRoteiro: true }, [antiga], ADD).passo).toBe("gravar");
  });
  it("gravação que já andava antes de entrar na lista continua de onde está", () => {
    const antes = s({ id: "s7", status: "bruto", criadaEm: "2026-12-01T12:00:00Z" });
    expect(passoDoPlanejamento("p", { temRoteiro: true }, [antes], ADD)).toMatchObject({ passo: "enviar", href: "/app/sessao/s7" });
    const fechou = s({ id: "s8", status: "validado", total: 3, aprovados: 3, criadaEm: "2026-12-02T12:00:00Z" });
    expect(passoDoPlanejamento("p", { temRoteiro: true }, [antes, fechou], ADD).passo).toBe("gravar");
  });
  it("sessão na lixeira não conta; vale a mais recente", () => {
    const lixo = s({ id: "s9", status: "bruto", naLixeira: true, criadaEm: "2026-12-06T12:00:00Z" });
    const viva = s({ id: "s2", status: "bruto", criadaEm: "2026-12-05T12:00:00Z" });
    expect(passoDoPlanejamento("p", { temRoteiro: true }, [lixo, viva], ADD)).toMatchObject({ passo: "enviar", href: "/app/sessao/s2" });
    expect(passoDoPlanejamento("p", { temRoteiro: true }, [s({ id: "s3", criadaEm: "2026-12-05T10:00:00Z" }), viva], ADD)).toMatchObject({ href: "/app/sessao/s2" });
  });
});

describe("montarPlanejamento (21)", () => {
  it("segue a posição, larga produto que não existe mais e separa os concluídos", () => {
    
    const r = montarPlanejamento(
      [
        { produtoId: "b", posicao: 1, adicionadoEm: ADD },
        { produtoId: "a", posicao: 0, adicionadoEm: ADD },
        { produtoId: "x", posicao: 2, adicionadoEm: ADD },
        { produtoId: "c", posicao: 3, adicionadoEm: ADD },
      ],
      { a: "Regata", b: "Bermuda", c: "Tênis" },
      new Set(["b", "c"]),
      [s({ id: "s5", produtoId: "c", status: "validado", total: 3, aprovados: 3 })],
    );
    expect(r.itens.map((i) => [i.produtoId, i.passo.passo])).toEqual([["a", "curadoria"], ["b", "gravar"]]);
    expect(r.concluidos).toEqual(["c"]);
  });
});
