import { describe, expect, it } from "vitest";
import { blocosDaSessao, duracao, juntarBlocos, porDia, type SessaoTempo } from "./blocos";

const T = (iso: string) => Date.parse(iso);
const H = 3_600_000;
const M = 60_000;
const sessao = (t: SessaoTempo["t"], o: Partial<SessaoTempo> = {}): SessaoTempo => ({ id: "s1", produtoId: "p1", atualizadaEm: "2026-12-05T23:00:00Z", t, ...o });

describe("blocosDaSessao (23)", () => {
  it("sem ponto: intervalos guardados sem as pausas, aproximado", () => {
    const s = sessao({ prep_ini: T("2026-12-05T13:00:00Z"), prep_fim: T("2026-12-05T14:00:00Z"), pausas: { prep: [[T("2026-12-05T13:20:00Z"), T("2026-12-05T13:40:00Z")]] } });
    const b = blocosDaSessao(s, []);
    expect(b.map((x) => [x.etapa, x.fim - x.inicio, x.aproximado])).toEqual([["curadoria", 20 * M, true], ["curadoria", 20 * M, true]]);
  });
  it("com ponto da etapa: o ponto manda e o intervalo guardado da mesma etapa não soma", () => {
    const s = sessao({ prep_ini: T("2026-12-05T13:00:00Z"), prep_fim: T("2026-12-05T15:00:00Z") });
    const b = blocosDaSessao(s, [{ sessaoId: "s1", etapa: "curadoria", inicio: "2026-12-05T13:00:00Z", fim: "2026-12-05T13:30:00Z" }]);
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ etapa: "curadoria", aproximado: false });
    expect(b[0].fim - b[0].inicio).toBe(30 * M);
  });
  it("gravação no app Câmera (sem ponto de gravação) usa rec, limitado a 3 h, e não é aproximado se a sessão tem ponto", () => {
    const s = sessao({ rec_ini: T("2026-12-05T10:00:00Z"), rec_fim: T("2026-12-05T15:00:00Z") });
    const b = blocosDaSessao(s, [{ sessaoId: "s1", etapa: "curadoria", inicio: "2026-12-05T09:00:00Z", fim: "2026-12-05T09:30:00Z" }]);
    const g = b.find((x) => x.etapa === "gravacao")!;
    expect(g.fim - g.inicio).toBe(3 * H);
    expect(g.aproximado).toBe(false);
  });
  it("gravação sempre vem do intervalo guardado (o app Câmera esconde a página), mesmo com ponto de gravação", () => {
    const s = sessao({ rec_ini: T("2026-12-05T10:00:00Z"), rec_fim: T("2026-12-05T11:00:00Z") });
    const b = blocosDaSessao(s, [{ sessaoId: "s1", etapa: "gravacao", inicio: "2026-12-05T10:00:00Z", fim: "2026-12-05T10:05:00Z" }]);
    expect(b.map((x) => [x.etapa, x.fim - x.inicio, x.aproximado])).toEqual([["gravacao", H, false]]);
  });
  it("etapa aberta: pausa aberta fecha o trecho", () => {
    const a = blocosDaSessao(sessao({ val_ini: T("2026-12-05T13:00:00Z"), pausas: { val: [[T("2026-12-05T13:10:00Z"), null]] } }), []);
    expect(a.map((x) => x.fim - x.inicio)).toEqual([10 * M]);
  });
});

describe("revisão final (23)", () => {
  it("ponto chegou no meio da etapa: o guardado antes do primeiro ponto conta (aproximado), depois não", () => {
    const s = sessao({ prep_ini: T("2026-12-05T10:00:00Z"), prep_fim: T("2026-12-05T14:00:00Z") });
    const b = blocosDaSessao(s, [{ sessaoId: "s1", etapa: "curadoria", inicio: "2026-12-05T12:00:00Z", fim: "2026-12-05T12:30:00Z" }]);
    expect(b.map((x) => [x.fim - x.inicio, x.aproximado])).toEqual([[H, true], [30 * M, false]]);
  });
  it("gravação do intervalo guardado é registro ao vivo: nunca aproximado; curadoria do guardado sempre é", () => {
    const b = blocosDaSessao(sessao({ prep_ini: T("2026-12-05T10:00:00Z"), prep_fim: T("2026-12-05T10:30:00Z"), rec_ini: T("2026-12-05T11:00:00Z"), rec_fim: T("2026-12-05T11:30:00Z") }), []);
    expect(b.map((x) => [x.etapa, x.aproximado])).toEqual([["curadoria", true], ["gravacao", false]]);
  });
  it("blocos que se sobrepõem não somam duas vezes no dia", () => {
    const b = [
      { sessaoId: "s1", produtoId: null, etapa: "gravacao" as const, inicio: T("2026-12-05T13:00:00Z"), fim: T("2026-12-05T14:00:00Z"), aproximado: false },
      { sessaoId: "s2", produtoId: null, etapa: "curadoria" as const, inicio: T("2026-12-05T13:30:00Z"), fim: T("2026-12-05T15:00:00Z"), aproximado: true },
    ];
    expect(porDia(b, "2026-12-05", "2026-12-05")["2026-12-05"]).toEqual({ total: 2 * H, gravacao: H, curadoria: H, revisao: 0 });
  });
});

describe("teste no staging (23)", () => {
  it("passado sem fim conhecido (sem prep_fim e sem pausa aberta) não vira bloco; com fim, até 1 h", () => {
    expect(blocosDaSessao(sessao({ prep_ini: T("2026-12-05T10:00:00Z") }, { atualizadaEm: "2026-12-05T13:00:00Z" }), [])).toEqual([]);
    const b = blocosDaSessao(sessao({ val_ini: T("2026-12-05T10:00:00Z"), val_fim: T("2026-12-05T13:00:00Z") }), []);
    expect(b.map((x) => x.fim - x.inicio)).toEqual([H]);
  });
  it("juntarBlocos: mesma sessão e etapa com intervalo de até 10 min viram um; menos de 1 min some", () => {
    const base = { sessaoId: "s1", produtoId: null, etapa: "curadoria" as const, aproximado: true };
    const r = juntarBlocos([
      { ...base, inicio: T("2026-12-05T10:00:00Z"), fim: T("2026-12-05T10:01:00Z") },
      { ...base, inicio: T("2026-12-05T10:03:00Z"), fim: T("2026-12-05T10:05:00Z") },
      { ...base, sessaoId: "s2", inicio: T("2026-12-05T11:00:00Z"), fim: T("2026-12-05T11:00:20Z") },
    ]);
    expect(r.map((x) => [x.sessaoId, x.fim - x.inicio])).toEqual([["s1", 5 * M]]);
  });
});

describe("porDia (23)", () => {
  it("bloco que atravessa a meia-noite de São Paulo divide entre os dias", () => {
    // 23:30 → 00:30 em São Paulo (UTC−3)
    const r = porDia([{ sessaoId: "s1", produtoId: null, etapa: "revisao", inicio: T("2026-12-06T02:30:00Z"), fim: T("2026-12-06T03:30:00Z"), aproximado: false }], "2026-12-05", "2026-12-06");
    expect(r["2026-12-05"]).toMatchObject({ total: 30 * M, revisao: 30 * M });
    expect(r["2026-12-06"]).toMatchObject({ total: 30 * M });
  });
  it("dias sem trabalho aparecem com zero", () => {
    expect(porDia([], "2026-12-01", "2026-12-02")["2026-12-02"]).toEqual({ total: 0, curadoria: 0, gravacao: 0, revisao: 0 });
  });
});

describe("duracao", () => {
  it("formata", () => {
    expect([0, 45 * M, 60 * M, 200 * M, 59 * 1000].map(duracao)).toEqual(["0 min", "45 min", "1 h", "3 h 20 min", "1 min"]);
  });
});
