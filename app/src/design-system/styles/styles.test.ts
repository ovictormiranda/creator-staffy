import { readFileSync } from "node:fs";
import { join } from "node:path";

const raiz = join(__dirname, "..", "..");
const ler = (caminho: string) => readFileSync(join(raiz, caminho), "utf8");

describe("estilos do design system", () => {
  it("components.css não depende do Google Fonts", () => {
    expect(ler("design-system/styles/components.css")).not.toContain("fonts.googleapis.com");
  });

  it("tokens.css carrega a Satoshi local nos 3 pesos com swap", () => {
    const tokens = ler("design-system/styles/tokens.css");
    for (const arquivo of ["Regular", "Medium", "Bold"]) {
      expect(tokens).toContain(`url("/fonts/Satoshi-${arquivo}.woff2")`);
    }
    expect(tokens).toContain("font-display: swap");
  });

  it("toda variável usada nos componentes existe nos tokens ou no próprio CSS", () => {
    const tokens = ler("design-system/styles/tokens.css");
    const componentes = ler("design-system/styles/components.css");
    const definidas = new Set(
      [...(tokens + componentes).matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]),
    );
    const usadas = new Set([...componentes.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]));
    expect([...usadas].filter((v) => !definidas.has(v))).toEqual([]);
  });

  it("globals.css importa os dois arquivos e liga os tokens ao Tailwind", () => {
    const globais = ler("app/globals.css");
    expect(globais).toContain("design-system/styles/tokens.css");
    expect(globais).toContain("design-system/styles/components.css");
    expect(globais).toContain("@theme inline");
  });
});
