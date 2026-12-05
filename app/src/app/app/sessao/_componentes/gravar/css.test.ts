// @vitest-environment node
// 10 (revisão final): regras de CSS da tela de gravação que os testes de tela não enxergam.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

const css = postcss.parse(readFileSync(fileURLToPath(new URL("./gravar.css", import.meta.url)), "utf8"));

describe("gravar.css", () => {
  it("nenhum font: abreviado com inherit (o navegador descarta a declaração inteira)", () => {
    const ruins: string[] = [];
    css.walkDecls("font", (d) => {
      if (/\binherit\b/.test(d.value) && d.value.trim() !== "inherit") ruins.push(`${(d.parent as postcss.Rule).selector}: ${d.value}`);
    });
    expect(ruins).toEqual([]);
  });
  it("todo botão da tela tem pelo menos 44 px de altura e largura (exceto o de gravar, maior)", () => {
    const pequenos: string[] = [];
    css.walkRules((r) => {
      if (!/button/.test(r.selector) || /:disabled|aria-pressed|\.folha/.test(r.selector)) return;
      for (const prop of ["min-height", "min-width"]) {
        r.walkDecls(prop, (d) => {
          if (parseFloat(d.value) < 44) pequenos.push(`${r.selector} ${prop}: ${d.value}`);
        });
      }
    });
    expect(pequenos).toEqual([]);
  });
  it("grupos de botões com pelo menos 12 px entre eles", () => {
    const apertados: string[] = [];
    for (const sel of [".bloco-topo", ".bloco-modo", ".bloco-lupas", ".tele-ctl", ".gravar-nav", ".gravar-nav-parte", ".gravar-topo .gravar-cenario"]) {
      css.walkRules((r) => {
        if (r.selector !== sel) return;
        r.walkDecls("gap", (d) => {
          if (parseFloat(d.value) < 12) apertados.push(`${sel} gap: ${d.value}`);
        });
      });
    }
    expect(apertados).toEqual([]);
  });
  it("11: base desligada fica apagada; rótulos da barra não quebram linha", () => {
    const tem = (sel: string, prop: string) => {
      let v: string | null = null;
      css.walkRules((r) => {
        if (r.selector.split(",").map((x) => x.trim()).includes(sel)) r.walkDecls(prop, (d) => void (v = d.value));
      });
      return v;
    };
    expect(tem(".gravar-base > button:disabled", "opacity")).toBe(".35");
    expect(tem(".gravar-nav button", "white-space")).toBe("nowrap");
  });
});
