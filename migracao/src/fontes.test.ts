import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { backupFixture } from "../test/fixtures.ts";
import { lerFontes } from "./fontes.ts";

it("lê as coleções da nuvem (formato {id, data}), a curadoria, o SQLite e os documentos", async () => {
  const { pasta } = await backupFixture();
  const f = lerFontes(pasta);
  expect(f.nuvem.sessoes.map((s) => s.id)).toEqual(["s1", "s2"]);
  expect(f.nuvem.posts).toHaveLength(3);
  expect(f.nuvem.producao[0].sessao).toBe("s1");
  expect(Object.keys(f.nuvem).sort()).toEqual(["agenda", "amostras", "posts", "producao", "roteiros", "sessoes"]);
  expect((f.curadoria.videos as unknown[]).length).toBe(2);
  expect(f.sqlite.produtos.map((p) => p.pid)).toEqual(["111", "222"]);
  expect(f.sqlite.videos).toHaveLength(2);
  expect(f.sqlite.agenda).toHaveLength(2);
  expect(f.documentos.map((d) => d.caminho).sort()).toEqual([
    "caderno-de-aprendizados.md",
    "desempenho/analise_nov.md",
    "desempenho/gmv.tsv",
    "perfil.md",
  ]);
  expect(f.documentos.find((d) => d.caminho === "perfil.md")?.conteudo).toBe("# Perfil\nTom leve.");
});

it("arquivo alterado depois do backup: erro citando o arquivo", async () => {
  const { pasta } = await backupFixture();
  appendFileSync(join(pasta, "nuvem.json"), " ");
  expect(() => lerFontes(pasta)).toThrow(/nuvem\.json/);
});
