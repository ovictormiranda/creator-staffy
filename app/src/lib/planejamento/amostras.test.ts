import { describe, expect, it } from "vitest";
import { situacoesDoProduto } from "@/lib/produtos/amostras";
import { amostrasDoEstudio } from "./amostras";

const HOJE = "2026-12-18";
const sit = (p: string, id: string, controle: "prazo" | "aguardando" | "antigo", recebidoEm: string | null, entregas = false) =>
  situacoesDoProduto([{ id, produtoId: p, controle, recebidoEm, prazoDias: 14 }], entregas ? [{ id: "e", tipo: "video", feitoEm: HOJE, origem: "manual", amostraId: id }] : [], HOJE);

describe("amostrasDoEstudio (24)", () => {
  it("só em aberto, vencidas primeiro; passo do planejamento ou Fazer curadoria", () => {
    const r = amostrasDoEstudio(
      { a: sit("a", "a1", "prazo", "2026-12-10"), b: sit("b", "b1", "prazo", "2026-11-01"), c: sit("c", "c1", "prazo", "2026-12-10", true), d: sit("d", "d1", "antigo", null), x: sit("x", "x1", "aguardando", null) },
      { a: { nome: "A", foto: null }, b: { nome: "B", foto: "/f" }, c: { nome: "C", foto: null }, d: { nome: "D", foto: null } },
      [{ id: "i1", sessaoId: "s1", produtoId: "b", nome: "B", foto: "/f", passo: { passo: "revisar", rotulo: "Iniciar revisão", href: "/app/sessao/s1" } }],
    );
    expect(r.map((x) => [x.nome, x.item.situacao.estado, x.passo.rotulo])).toEqual([
      ["B", "vencido", "Iniciar revisão"],
      ["A", "contando", "Fazer curadoria"],
    ]);
    expect(r[1].passo).toEqual({ rotulo: "Fazer curadoria", href: "/app/sessao/nova?produto=a&ciclo=novo" });
  });
});
