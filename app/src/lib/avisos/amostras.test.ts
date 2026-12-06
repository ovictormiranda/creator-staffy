// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { dispararAmostras, mensagemDaAmostra, type DepsAvisoAmostra } from "./amostras";

const INSC = { endpoint: "e", p256dh: "p", auth: "a" };
const linha = (marco: number, x: Partial<Awaited<ReturnType<DepsAvisoAmostra["pendentes"]>>[number]> = {}) => ({
  amostra_id: `a${marco}`, produto_id: "p1", produto: "Conjunto academia", marco, vence_em: "2026-12-20", destinatarios: ["dona", "oper"], ...x,
});
function montar(o: Partial<DepsAvisoAmostra> = {}) {
  const deps: DepsAvisoAmostra = {
    pendentes: vi.fn(async () => [linha(5)]),
    marcar: vi.fn(async () => true),
    inscricoes: vi.fn(async () => [INSC]),
    enviar: vi.fn(async () => 201),
    desativar: vi.fn(async () => {}),
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    ...o,
  };
  return deps;
}

describe("avisos do prazo das amostras (16)", () => {
  it("mensagens dos três marcos", () => {
    const m = (marco: 5 | 3 | 0) => mensagemDaAmostra({ produto: "Conjunto academia", produtoId: "p1", marco, venceEm: "2026-12-20" });
    expect(m(5)).toEqual({ titulo: "Faltam 5 dias: Conjunto academia", corpo: "Poste o vídeo ou faça a live até 20/12.", url: "/app/produtos/p1" });
    expect(m(3).titulo).toBe("Faltam 3 dias: Conjunto academia");
    expect(m(0)).toEqual({ titulo: "Último dia: Conjunto academia", corpo: "Hoje é o último dia para o vídeo ou a live.", url: "/app/produtos/p1" });
  });
  it("manda para todos os destinatários", async () => {
    const d = montar();
    expect(await dispararAmostras(d)).toEqual({ avisos: 1, enviados: 2 });
    expect(d.marcar).toHaveBeenCalledWith("a5", 5);
    expect(d.inscricoes).toHaveBeenCalledWith("dona");
    expect(d.inscricoes).toHaveBeenCalledWith("oper");
  });
  it("marca antes e sai uma vez", async () => {
    const d = montar({ marcar: vi.fn(async () => false) });
    expect(await dispararAmostras(d)).toEqual({ avisos: 0, enviados: 0 });
    expect(d.enviar).not.toHaveBeenCalled();
  });
  it("inscrição 410 é desativada; erro de envio não para os outros", async () => {
    const enviar = vi.fn().mockResolvedValueOnce(410).mockRejectedValueOnce(new Error("rede"));
    const d = montar({ enviar, pendentes: vi.fn(async () => [linha(0)]) });
    expect(await dispararAmostras(d)).toEqual({ avisos: 1, enviados: 0 });
    expect(d.desativar).toHaveBeenCalledWith("e");
    expect(d.log.warn).toHaveBeenCalled();
  });
});
