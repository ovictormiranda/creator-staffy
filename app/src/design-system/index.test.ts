// @vitest-environment node
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { loadOriginal } from "../../test/ds-oracle";
import { previewCases } from "../../test/ds-previews";
import * as DS from "./index";

describe("índice do design system", () => {
  it("exporta exatamente o que o original exportava", () => {
    expect(Object.keys(DS).sort()).toEqual(Object.keys(loadOriginal()).sort());
  });

  it("todo componente renderiza no servidor, sem DOM", () => {
    for (const [nome, item] of Object.entries(DS)) {
      if (nome === "toast") continue;
      const props = previewCases(nome)[0] ?? PADRAO[nome] ?? {};
      expect(() => renderToString(createElement(item as React.ComponentType<object>, props)), nome).not.toThrow();
    }
  });
});

const PADRAO: Record<string, object> = {
  Menu: { items: [{ label: "A" }] },
  VersionedField: { label: "Legenda", versions: ["x"] },
  ToastViewport: {},
};
