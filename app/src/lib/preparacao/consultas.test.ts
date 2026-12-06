// 18: curadoria() junta os exemplos globais do nicho com os da creator e expõe os de todos os nichos.
import { describe, expect, it, vi } from "vitest";

let linhas: Record<string, unknown>[] = [];
function consulta() {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "is", "in", "or", "order", "limit"]) q[m] = () => q;
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: linhas, error: null }).then(ok);
  return q;
}
vi.mock("@/lib/supabase/server", () => ({ criarClienteServidor: async () => ({ from: () => consulta() }) }));

describe("curadoria (18)", () => {
  it("curadoria junta exemplos globais e da creator sem repetir", async () => {
    linhas = [
      { creator_id: null, tipo: "exemplo", chave: "Moda", dados: [{ t: "A", g: "Olha essa blusa", v: 10 }, { t: "B", g: "Global dois" }] },
      { creator_id: "c1", tipo: "exemplo", chave: "Moda", dados: [{ t: "C", g: "olha  essa BLUSA" }, { t: "D", g: "Dela" }] },
    ];
    const { curadoria } = await import("./consultas");
    const c = await curadoria("c1", "Moda");
    expect(c.exemplos.map((e) => e.g)).toEqual(["Olha essa blusa", "Global dois", "Dela"]);
  });
  it("curadoria devolve exemplosDeTodos de todos os nichos", async () => {
    linhas = [
      { creator_id: null, tipo: "exemplo", chave: "Moda", dados: [{ t: "A", g: "m1" }] },
      { creator_id: null, tipo: "exemplo", chave: "Beleza", dados: [{ t: "A", g: "b1" }] },
      { creator_id: null, tipo: "exemplo", chave: "Outro", dados: [{ t: "A", g: "o1" }] },
    ];
    const { curadoria } = await import("./consultas");
    const c = await curadoria("c1", "Casa");
    expect(c.exemplos).toEqual([]);
    expect(c.exemplosDeTodos.map((e) => e.g).sort()).toEqual(["b1", "m1", "o1"]);
  });
});
