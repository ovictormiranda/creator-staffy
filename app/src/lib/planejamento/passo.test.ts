import { describe, expect, it } from "vitest";
import type { ResumoSessao } from "@/lib/produtos/etapas";
import { montarPlanejamento, passoDoItem } from "./passo";

const s = (x: Partial<ResumoSessao>): ResumoSessao => ({
  id: "s1", produtoId: "p", status: "preparando", criadaEm: "2026-12-05T12:00:00Z", teste: false, naLixeira: false, tipo: "normal",
  andando: false, total: 0, pendentes: 0, aprovados: 0, postados: 0, ganchos: 16, ganchosFeitos: 0, ...x,
});

describe("passoDoItem (24: um item = um ciclo)", () => {
  it("sem gravação ligada → Fazer curadoria (ciclo novo)", () => {
    expect(passoDoItem("p", undefined)).toEqual({ passo: "curadoria", rotulo: "Fazer curadoria", href: "/app/sessao/nova?produto=p&ciclo=novo" });
    expect(passoDoItem("p", s({ naLixeira: true }))).toMatchObject({ rotulo: "Fazer curadoria" });
  });
  it("segue a gravação do próprio item", () => {
    expect(passoDoItem("p", s({ status: "preparando" }))).toEqual({ passo: "curadoria", rotulo: "Continuar curadoria", href: "/app/sessao/s1" });
    expect(passoDoItem("p", s({ status: "pronto" }))).toMatchObject({ passo: "gravar", rotulo: "Iniciar gravação" });
    expect(passoDoItem("p", s({ status: "gravando" }))).toMatchObject({ passo: "gravar", rotulo: "Continuar gravação" });
    expect(passoDoItem("p", s({ status: "bruto" }))).toMatchObject({ passo: "enviar", rotulo: "Enviar para edição" });
    expect(passoDoItem("p", s({ status: "gravado", andando: true }))).toEqual({ passo: "editando", rotulo: "Em edição" });
    expect(passoDoItem("p", s({ status: "validando", total: 30, pendentes: 30 }))).toMatchObject({ passo: "revisar", rotulo: "Iniciar revisão" });
    expect(passoDoItem("p", s({ status: "validado", total: 3, aprovados: 3 })).passo).toBe("concluido");
  });
});

describe("montarPlanejamento (24)", () => {
  it("mesmo produto duas vezes, cada um no seu passo; produto que saiu some; concluído volta para sair", () => {
    const r = montarPlanejamento(
      [
        { id: "i2", produtoId: "a", sessaoId: null, posicao: 1 },
        { id: "i1", produtoId: "a", sessaoId: "s1", posicao: 0 },
        { id: "i3", produtoId: "x", sessaoId: null, posicao: 2 },
        { id: "i4", produtoId: "b", sessaoId: "s4", posicao: 3 },
      ],
      { a: { nome: "Blusa morcego", foto: "/f/a" }, b: { nome: "Saia", foto: null } },
      [s({ id: "s1", produtoId: "a", status: "validando", total: 30, pendentes: 10 }), s({ id: "s4", produtoId: "b", status: "validado", total: 3, aprovados: 3 })],
    );
    expect(r.itens.map((i) => [i.id, i.nome, i.foto, i.passo.passo])).toEqual([
      ["i1", "Blusa morcego", "/f/a", "revisar"],
      ["i2", "Blusa morcego", "/f/a", "curadoria"],
    ]);
    expect(r.concluidos).toEqual(["i4"]);
  });
  it("29: empate na posição → o mais antigo primeiro", () => {
    const linhas = [
      { id: "b", produtoId: "p1", sessaoId: null, posicao: 0, adicionadoEm: "2026-12-10T10:00:00Z" },
      { id: "a", produtoId: "p2", sessaoId: null, posicao: 0, adicionadoEm: "2026-12-11T10:00:00Z" },
    ];
    const r = montarPlanejamento(linhas, { p1: { nome: "Um", foto: null }, p2: { nome: "Dois", foto: null } }, []);
    expect(r.itens.map((x) => x.id)).toEqual(["b", "a"]);
  });
});
