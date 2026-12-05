import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { curadoriaExemplo, mundoProtipo, roteiroExemplo } from "./__dourado__/fixtures";
import { validarFinal } from "./regras";
import { juntar, novaSessao, novaSessaoUnica, separar } from "./sessao";
import type { Sessao } from "./tipos";

const prototipo = createRequire(import.meta.url)("./__dourado__/prototipo.cjs");
const sem = (o: Record<string, unknown>, ks: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(k)));
// produto_id vem da coluna da linha, não do conteúdo da sessão
const SO_PROTOTIPO = ["id", "edicoes", "criado_em", "agenda", "produto_id"];

describe("sessão nova (igual ao protótipo)", () => {
  it("normal", () => {
    const p = prototipo(mundoProtipo());
    // 11: cenário e modo já vêm escolhidos (1, "mesmo"); o resto igual ao protótipo
    expect(sem(novaSessao(roteiroExemplo(), 1_000_000), ["produto_id", "cen", "modo"])).toEqual(sem(p.novaSessao("p1"), [...SO_PROTOTIPO, "cen", "modo"]));
  });
  it("11: normal já vem com 1 cenário e tudo no mesmo canto (ela pode mudar)", () => {
    const s = novaSessao(roteiroExemplo(), 1_000_000);
    expect(s.cen).toBe(1);
    expect(s.modo).toBe("mesmo");
    expect(s.cen_req).toBe(true);
    const v = validarFinal({ ...s, id: "s" } as Sessao);
    expect(v.ok ? "" : v.mensagem).not.toContain("Escolha quantos cenários");
  });
  it("vídeo único", () => {
    const p = prototipo(mundoProtipo());
    expect(sem(novaSessaoUnica(roteiroExemplo(), curadoriaExemplo(), "tryon", 1_000_000), ["produto_id"])).toEqual(sem(p.novaSessaoUnica("p1", "tryon"), SO_PROTOTIPO));
  });
  it("formato sem roteiro de cenas lança", () => {
    expect(() => novaSessaoUnica(roteiroExemplo(), curadoriaExemplo(), "nao-existe", 1)).toThrow();
  });
});

describe("juntar e separar", () => {
  const importada = {
    id: "s1",
    tipo: "normal",
    status: "preparando",
    produto_id: "p1",
    config: { cen_req: false, modo: "mesmo", produto_nome: "Blusa", producao: { arquivado: true, videos: { a: 1 } }, pausas: { prep: [[1, 2]] } },
    roteiro: { ganchos: [{ hist: [{ texto: "g" }], i: 0 }], ctas: [], modulos: [{ texto: "m", obrig: false }], mod_sel: [0], feitos: { g0: true } },
    tempos: { prep_ini: 10, prep_fim: null, rec_ini: null },
  };
  it("separar(juntar(x)) devolve x, inclusive chaves que o app não conhece", () => {
    const s = juntar(importada);
    expect(s.cen ?? null).toBeNull();
    expect(s.ganchos[0].hist[0].texto).toBe("g");
    expect(separar(s)).toEqual({ status: importada.status, config: importada.config, roteiro: importada.roteiro, tempos: importada.tempos });
  });
  it("vídeo único importado (tipo só no config) continua único", () => {
    const linha = { ...importada, config: { ...importada.config, tipo: "unico", beats: [] } };
    expect(juntar(linha).tipo).toBe("unico");
    expect(separar(juntar(linha)).config).toEqual(linha.config);
  });
});
