import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { planejarCopia, type VideoAlvo } from "./midia.ts";

function pasta(arquivos: string[]): string {
  const raiz = mkdtempSync(join(tmpdir(), "editados-"));
  for (const a of arquivos) {
    mkdirSync(join(raiz, a, ".."), { recursive: true });
    writeFileSync(join(raiz, a), "x");
  }
  return raiz;
}

const C = "11111111-1111-4111-8111-111111111111";
const alvo = (id: string, arquivo: string, produto: string | null = "vestido", sessaoLegado = "s1"): VideoAlvo => ({
  id,
  creatorId: C,
  sessaoId: "22222222-2222-4222-8222-222222222222",
  sessaoLegado,
  legadoId: `${sessaoLegado}_${arquivo}`,
  arquivo,
  produto,
});

describe("planejarCopia", () => {
  it("prefere a versão cheia à da pasta app/ e acha a capa", () => {
    const raiz = pasta(["2026-11-25/vestido/v-01.mp4", "2026-11-25/vestido/app/v-01.mp4", "2026-11-25/vestido/capas/v-01.jpg"]);
    const r = planejarCopia([alvo("a", "v-01")], raiz);
    expect(r.problemas).toEqual([]);
    expect(r.itens).toEqual([
      { videoId: "a", creatorId: C, sessaoId: alvo("a", "v-01").sessaoId, video: join(raiz, "2026-11-25/vestido/v-01.mp4"), capa: join(raiz, "2026-11-25/vestido/capas/v-01.jpg") },
    ]);
  });

  it("sem a versão cheia usa a da pasta app/; sem capa, capa null", () => {
    const raiz = pasta(["2026-11-25/vestido/app/v-02.mp4"]);
    const r = planejarCopia([alvo("a", "v-02")], raiz);
    expect(r.problemas).toEqual([]);
    expect(r.itens[0].video).toBe(join(raiz, "2026-11-25/vestido/app/v-02.mp4"));
    expect(r.itens[0].capa).toBeNull();
  });

  it("ignora _troca_antigo, _to_delete e pastas -vN", () => {
    const raiz = pasta(["2026-11-25/vestido/_troca_antigo/v-03.mp4", "2026-11-25/vestido-v2/v-03.mp4", "2026-11-25/vestido/v-03.mp4"]);
    const r = planejarCopia([alvo("a", "v-03")], raiz);
    expect(r.problemas).toEqual([]);
    expect(r.itens[0].video).toBe(join(raiz, "2026-11-25/vestido/v-03.mp4"));
  });

  it("arquivo faltando, produto em duas datas, sem arquivo ou nome estranho → problemas", () => {
    const raiz = pasta(["2026-11-25/vestido/v-01.mp4", "2026-11-26/vestido/v-01.mp4", "2026-11-26/blusa/b-01.mp4"]);
    const r = planejarCopia(
      [alvo("a", "v-01"), alvo("b", "b-09", "blusa", "s2"), alvo("c", "", "blusa", "s2"), alvo("d", "../x", "blusa", "s2"), alvo("e", "b-01", null, "s3")],
      raiz,
    );
    expect(r.itens).toEqual([]);
    expect(r.problemas).toHaveLength(5);
    expect(r.problemas[0]).toMatch(/s1_v-01.*2 pastas/);
    expect(r.problemas[1]).toMatch(/s2_b-09.*não achei/);
  });

  it("o mapa (sessão legado → pasta) resolve o produto em duas datas", () => {
    const raiz = pasta(["2026-11-25/vestido/v-01.mp4", "2026-11-26/vestido/v-01.mp4"]);
    const r = planejarCopia([alvo("a", "v-01")], raiz, { s1: "2026-11-26/vestido" });
    expect(r.problemas).toEqual([]);
    expect(r.itens[0].video).toBe(join(raiz, "2026-11-26/vestido/v-01.mp4"));
  });

  it("mapa apontando para fora da pasta é recusado", () => {
    const raiz = pasta(["2026-11-25/vestido/v-01.mp4"]);
    const r = planejarCopia([alvo("a", "v-01")], raiz, { s1: "../../etc" });
    expect(r.problemas).toHaveLength(1);
  });
});
