// @vitest-environment node
// 11: o navegador descarta `font:` abreviado com `inherit` no lugar da família — a declaração inteira some.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

const raiz = fileURLToPath(new URL("../src", import.meta.url));

describe("CSS do app", () => {
  it("nenhum font: abreviado com inherit (só font: inherit sozinho)", () => {
    const arquivos = readdirSync(raiz, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".css"));
    expect(arquivos.length).toBeGreaterThan(5);
    const ruins: string[] = [];
    for (const f of arquivos) {
      postcss.parse(readFileSync(`${raiz}/${f}`, "utf8")).walkDecls("font", (d) => {
        if (/\binherit\b/.test(d.value) && d.value.trim() !== "inherit") ruins.push(`${f}: ${(d.parent as postcss.Rule).selector} { font: ${d.value} }`);
      });
    }
    expect(ruins).toEqual([]);
  });
});
